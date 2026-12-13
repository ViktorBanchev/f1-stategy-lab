import numpy as np
from .models import Race, Lap


def calculate_stint_degradation(laps: list[Lap]) -> list[dict]:
    """Групира обиколките по стинтове и смята линейна регресия (slope и intercept) за всеки."""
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


def simulate_strategy(
    race: Race,
    driver_laps: list[Lap],
    pit_stops: list[dict],
) -> dict:
    """What-If симулатор за произволен брой питстопове (0-stop, 1-stop, 2-stop, 3-stop)."""
    stints = calculate_stint_degradation(driver_laps)
    if not stints:
        return {"error": "Няма достатъчно данни за този пилот"}

    compound_models = {s["compound"]: s for s in stints}
    fallback_model = stints[-1]

    stops = sorted(pit_stops, key=lambda s: s["lap"])
    pit_laps_map = {s["lap"]: s["compound"].upper() for s in stops}

    current_compound = stints[0]["compound"]
    tyre_age = 0
    total_time = 0.0
    lap_by_lap = []

    for lap_num in range(1, race.total_laps + 1):
        tyre_age += 1
        model = compound_models.get(current_compound, fallback_model)

        deg = max(model["slope"], 0.005)
        base = model["intercept"]
        fuel_penalty = (race.total_laps - lap_num) * race.fuel_effect

        lap_time = base + (deg * tyre_age) + fuel_penalty

        if lap_num in pit_laps_map:
            lap_time += race.pit_loss
            current_compound = pit_laps_map[lap_num]
            tyre_age = 0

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
        "available_models": {
            comp: {"base": m["intercept"], "deg": max(m["slope"], 0.005)}
            for comp, m in compound_models.items()
        },
        "laps": lap_by_lap,
    }