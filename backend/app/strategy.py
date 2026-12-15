import numpy as np
from sqlalchemy.orm import Session
from .models import Race, Lap

# Типови теоретични офсети спрямо MEDIUM, ако никой в състезанието не е карал сместа достатъчно дълго
THEORETICAL_OFFSETS = {
    "SOFT": {"delta": -0.35, "deg_mult": 1.65},
    "MEDIUM": {"delta": 0.0, "deg_mult": 1.0},
    "HARD": {"delta": 0.45, "deg_mult": 0.65},
}

# Праг на обиколките по смес, след който започва нелинеен срив на сцеплението (Tyre Cliff)
CLIFF_LAPS = {
    "SOFT": 16,
    "MEDIUM": 26,
    "HARD": 36,
}

MIN_STINT_LAPS_FOR_FIT = 5


def _fit_compound_regression(laps: list[Lap]) -> dict | None:
    """Смята линейна регресия (slope и intercept) върху списък от обиколки с еднаква смес."""
    if len(laps) < MIN_STINT_LAPS_FOR_FIT:
        return None

    x = np.array([l.tyre_life for l in laps], dtype=float)
    y = np.array([l.fuel_corrected_sec for l in laps], dtype=float)

    if np.unique(x).size < 2:
        return None

    slope, intercept = np.polyfit(x, y, 1)
    return {
        "base": round(float(intercept), 4),
        "deg": round(max(float(slope), 0.005), 4),
    }


def _calc_cliff_penalty(compound: str, tyre_age: int) -> float:
    """Връща наказанието в секунди при превишаване на живота на гумата."""
    cliff_start = CLIFF_LAPS.get(compound.upper(), 28)
    if tyre_age <= cliff_start:
        return 0.0
    return ((tyre_age - cliff_start) ** 1.5) * 0.025


def calculate_stint_degradation(laps: list[Lap]) -> list[dict]:
    """Групира обиколките по стинтове и смята линейна регресия за графиката на деградацията."""
    stints_map: dict[int, list[Lap]] = {}
    for lap in laps:
        stints_map.setdefault(lap.stint, []).append(lap)

    result = []
    for stint_num, stint_laps in sorted(stints_map.items()):
        stint_laps.sort(key=lambda l: l.tyre_life)

        x = np.array([l.tyre_life for l in stint_laps], dtype=float)
        y = np.array([l.fuel_corrected_sec for l in stint_laps], dtype=float)

        if len(x) >= 3 and np.unique(x).size >= 2:
            slope, intercept = np.polyfit(x, y, 1)
            predicted = (slope * x + intercept).tolist()
        else:
            slope = 0.0
            intercept = float(np.mean(y))
            predicted = y.tolist()

        result.append(
            {
                "stint": stint_num,
                "compound": stint_laps[0].compound,
                "is_fresh": all(getattr(l, "is_fresh", True) for l in stint_laps),
                "laps_count": len(stint_laps),
                "slope": round(float(slope), 4),
                "intercept": round(float(intercept), 4),
                "points": [
                    {
                        "lap_number": l.lap_number,
                        "tyre_life": l.tyre_life,
                        "raw_sec": l.lap_time_sec,
                        "fuel_corrected_sec": l.fuel_corrected_sec,
                        "predicted_sec": round(float(pred), 4),
                    }
                    for l, pred in zip(stint_laps, predicted)
                ],
            }
        )

    return result


def resolve_all_compound_models(
    db: Session,
    race_id: int,
    driver: str,
    driver_laps: list[Lap],
) -> dict[str, dict]:
    """
    v3 Каскаден модел за SOFT, MEDIUM и HARD:
    1. Собствени данни от състезанието с >= 5 обиколки (actual)
    2. Делта спрямо съотборника чрез обща референтна гума (teammate_delta)
    3. Медианна делта от пелотона спрямо референтна гума (field_delta)
    4. Теоретични Pirelli коефициенти (theoretical)
    """
    models: dict[str, dict] = {}
    driver_team = driver_laps[0].team

    # 1. Собствени данни
    by_comp: dict[str, list[Lap]] = {}
    for l in driver_laps:
        by_comp.setdefault(l.compound.upper(), []).append(l)

    for comp, comp_laps in by_comp.items():
        fit = _fit_compound_regression(comp_laps)
        if fit is not None:
            models[comp] = {**fit, "source": "actual"}

    # Резервен вариант, ако пилотът е отпаднал рано и няма нито един стинт >= 5 обиколки
    if not models:
        stints = calculate_stint_degradation(driver_laps)
        first = stints[0]
        models[first["compound"].upper()] = {
            "base": first["intercept"],
            "deg": max(first["slope"], 0.01),
            "source": "actual_short",
        }

    # Зареждаме останалите обиколки в състезанието за нива 2 и 3
    other_laps = (
        db.query(Lap)
        .filter(Lap.race_id == race_id, Lap.driver != driver)
        .all()
    )

    # 2. Съотборник (еднакъв болид)
    teammate_laps = [l for l in other_laps if l.team == driver_team]
    tm_by_comp: dict[str, list[Lap]] = {}
    for l in teammate_laps:
        tm_by_comp.setdefault(l.compound.upper(), []).append(l)

    tm_models = {}
    for c, ls in tm_by_comp.items():
        fit = _fit_compound_regression(ls)
        if fit is not None:
            tm_models[c] = fit

    shared_tm = [c for c in models if c in tm_models]
    if shared_tm:
        anchor = shared_tm[0]
        driver_pace_delta = models[anchor]["base"] - tm_models[anchor]["base"]
        for comp in ("SOFT", "MEDIUM", "HARD"):
            if comp not in models and comp in tm_models:
                models[comp] = {
                    "base": round(tm_models[comp]["base"] + driver_pace_delta, 4),
                    "deg": tm_models[comp]["deg"],
                    "source": "teammate_delta",
                }

    # 3. Медианна делта от пелотона
    drivers_map: dict[str, dict[str, list[Lap]]] = {}
    for l in other_laps:
        drivers_map.setdefault(l.driver, {}).setdefault(l.compound.upper(), []).append(l)

    for comp in ("SOFT", "MEDIUM", "HARD"):
        if comp in models:
            continue

        deltas = []
        degs = []
        for other_drv, comp_dict in drivers_map.items():
            if comp not in comp_dict:
                continue
            other_target = _fit_compound_regression(comp_dict[comp])
            if other_target is None:
                continue

            common_anchors = [a for a in models if a in comp_dict]
            for anchor in common_anchors:
                other_anchor = _fit_compound_regression(comp_dict[anchor])
                if other_anchor is not None:
                    compound_delta = other_target["base"] - other_anchor["base"]
                    deltas.append((anchor, compound_delta))
                    degs.append(other_target["deg"])
                    break

        if deltas:
            anchor = deltas[0][0]
            relevant_deltas = [d for a, d in deltas if a == anchor]
            median_delta = float(np.median(relevant_deltas))
            median_deg = float(np.median(degs))
            models[comp] = {
                "base": round(models[anchor]["base"] + median_delta, 4),
                "deg": round(max(median_deg, 0.005), 4),
                "source": "field_delta",
            }

    # 4. Теоретичен резервен вариант (ако никой няма валиден дълъг стинт на тази смес)
    fallback_anchor = "MEDIUM" if "MEDIUM" in models else next(iter(models))
    anchor_model = models[fallback_anchor]
    anchor_offset = THEORETICAL_OFFSETS.get(fallback_anchor, THEORETICAL_OFFSETS["MEDIUM"])

    for comp in ("SOFT", "MEDIUM", "HARD"):
        if comp not in models:
            target_offset = THEORETICAL_OFFSETS[comp]
            rel_delta = target_offset["delta"] - anchor_offset["delta"]
            rel_deg = anchor_model["deg"] * (target_offset["deg_mult"] / anchor_offset["deg_mult"])
            models[comp] = {
                "base": round(anchor_model["base"] + rel_delta, 4),
                "deg": round(max(rel_deg, 0.005), 4),
                "source": "theoretical",
            }

    return models


def simulate_strategy(
    race: Race,
    driver_laps: list[Lap],
    pit_stops: list[dict],
    db: Session | None = None,
    start_compound: str | None = None,
    start_tyre_age: int = 0,
) -> dict:
    """What-If симулатор с поддръжка на употребявани гуми, tyre cliff и каскадни модели."""
    stints = calculate_stint_degradation(driver_laps)
    if not stints:
        return {"error": "Няма достатъчно данни за този пилот"}

    if db is not None:
        compound_models = resolve_all_compound_models(db, race.id, driver_laps[0].driver, driver_laps)
    else:
        compound_models = {
            s["compound"].upper(): {
                "base": s["intercept"],
                "deg": max(s["slope"], 0.005),
                "source": "actual",
            }
            for s in stints
        }

    stops = sorted(pit_stops, key=lambda s: s["lap"])
    pit_laps_map = {
        s["lap"]: {
            "compound": s["compound"].upper(),
            "tyre_age": int(s.get("tyre_age", 0)),
        }
        for s in stops
    }

    current_compound = (start_compound or stints[0]["compound"]).upper()
    tyre_age = start_tyre_age
    total_time = 0.0
    lap_by_lap = []

    for lap_num in range(1, race.total_laps + 1):
        tyre_age += 1
        model = compound_models[current_compound]

        deg = model["deg"]
        base = model["base"]
        fuel_penalty = (race.total_laps - lap_num) * race.fuel_effect
        cliff_penalty = _calc_cliff_penalty(current_compound, tyre_age)

        lap_time = base + (deg * tyre_age) + cliff_penalty + fuel_penalty

        if lap_num in pit_laps_map:
            lap_time += race.pit_loss
            current_compound = pit_laps_map[lap_num]["compound"]
            tyre_age = pit_laps_map[lap_num]["tyre_age"]

        total_time += lap_time
        lap_by_lap.append(
            {
                "lap": lap_num,
                "compound": current_compound,
                "tyre_age": tyre_age,
                "simulated_sec": round(lap_time, 3),
                "cumulative_sec": round(total_time, 2),
            }
        )

    return {
        "stops_count": len(stops),
        "pit_stops": stops,
        "total_race_time_sec": round(total_time, 2),
        "available_models": compound_models,
        "laps": lap_by_lap,
    }


def _fast_total_time(
    total_laps: int,
    fuel_effect: float,
    pit_loss: float,
    compound_models: dict[str, dict],
    start_compound: str,
    stops: list[tuple[int, str]],
) -> float:
    """Бързо изчисление само на общото време без строене на JSON масив (за Grid Search)."""
    pit_map = dict(stops)
    current_comp = start_compound
    tyre_age = 0
    total = 0.0

    for lap_num in range(1, total_laps + 1):
        tyre_age += 1
        m = compound_models[current_comp]
        cliff = _calc_cliff_penalty(current_comp, tyre_age)
        total += m["base"] + (m["deg"] * tyre_age) + cliff + ((total_laps - lap_num) * fuel_effect)

        if lap_num in pit_map:
            total += pit_loss
            current_comp = pit_map[lap_num]
            tyre_age = 0

    return round(total, 2)


def optimize_strategy(race: Race, driver_laps: list[Lap], db: Session) -> dict:
    """v4 Оптимизатор: сравнява 1-stop и 2-stop стратегии и връща Топ 3."""
    stints = calculate_stint_degradation(driver_laps)
    if not stints:
        return {"error": "Няма достатъчно данни"}

    models = resolve_all_compound_models(db, race.id, driver_laps[0].driver, driver_laps)
    compounds = ("SOFT", "MEDIUM", "HARD")
    candidates = []

    # 1-stop стратегии (през 2 обиколки за скорост)
    for start_c in compounds:
        for c1 in compounds:
            if len({start_c, c1}) < 2:  # FIA правило за 2 различни смеси
                continue
            for lap1 in range(8, race.total_laps - 6, 2):
                t = _fast_total_time(
                    race.total_laps, race.fuel_effect, race.pit_loss, models, start_c, [(lap1, c1)]
                )
                candidates.append(
                    {
                        "stops_count": 1,
                        "start_compound": start_c,
                        "pit_stops": [{"lap": lap1, "compound": c1}],
                        "total_time_sec": t,
                    }
                )

    # 2-stop стратегии (през 4 обиколки)
    for start_c in compounds:
        for c1 in compounds:
            for c2 in compounds:
                if len({start_c, c1, c2}) < 2:
                    continue
                for lap1 in range(8, race.total_laps - 16, 4):
                    for lap2 in range(lap1 + 10, race.total_laps - 6, 4):
                        t = _fast_total_time(
                            race.total_laps,
                            race.fuel_effect,
                            race.pit_loss,
                            models,
                            start_c,
                            [(lap1, c1), (lap2, c2)],
                        )
                        candidates.append(
                            {
                                "stops_count": 2,
                                "start_compound": start_c,
                                "pit_stops": [
                                    {"lap": lap1, "compound": c1},
                                    {"lap": lap2, "compound": c2},
                                ],
                                "total_time_sec": t,
                            }
                        )

    candidates.sort(key=lambda x: x["total_time_sec"])
    best_time = candidates[0]["total_time_sec"]
    for c in candidates[:3]:
        c["delta_to_best_sec"] = round(c["total_time_sec"] - best_time, 2)

    return {
        "driver": driver_laps[0].driver,
        "models_used": models,
        "evaluated_count": len(candidates),
        "top_strategies": candidates[:3],
    }
