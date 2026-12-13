from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .database import get_db
from .models import Race, Lap
from .strategy import calculate_stint_degradation, simulate_strategy

app = FastAPI(title="F1 Strategy Lab API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Pydantic схеми (аналог на TypeScript interfaces + Zod валидация)
class PitStopInput(BaseModel):
    lap: int = Field(..., ge=2, le=70, description="Обиколка на влизане в бокса")
    compound: str = Field(..., description="Нова смес гуми: SOFT, MEDIUM или HARD")


class SimulationRequest(BaseModel):
    pit_stops: list[PitStopInput] = Field(
        default_factory=lambda: [PitStopInput(lap=24, compound="HARD")],
        description="Списък с планирани питстопове",
    )


@app.get("/api/races")
def list_races(db: Session = Depends(get_db)):
    """Връща всички заредени състезания в базата."""
    races = db.query(Race).order_by(Race.year.desc(), Race.event_name).all()
    return [
        {
            "id": r.id,
            "year": r.year,
            "event_name": r.event_name,
            "total_laps": r.total_laps,
            "fuel_effect": r.fuel_effect,
            "pit_loss": r.pit_loss,
        }
        for r in races
    ]


@app.get("/api/races/{race_id}/drivers")
def list_drivers(race_id: int, db: Session = Depends(get_db)):
    """Връща всички пилоти и техните отбори за дадено състезание."""
    rows = (
        db.query(Lap.driver, Lap.team)
        .filter(Lap.race_id == race_id)
        .distinct()
        .order_by(Lap.driver)
        .all()
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Състезанието не е намерено")
    return [{"driver": r.driver, "team": r.team} for r in rows]


@app.get("/api/races/{race_id}/analysis/{driver}")
def get_driver_analysis(race_id: int, driver: str, db: Session = Depends(get_db)):
    """Връща реалните обиколки и регресионните криви на деградацията по стинтове."""
    laps = (
        db.query(Lap)
        .filter(Lap.race_id == race_id, Lap.driver == driver.upper())
        .order_by(Lap.lap_number)
        .all()
    )
    if not laps:
        raise HTTPException(status_code=404, detail="Няма обиколки за този пилот")

    return {
        "race_id": race_id,
        "driver": driver.upper(),
        "team": laps[0].team,
        "stints": calculate_stint_degradation(laps),
    }


@app.post("/api/races/{race_id}/simulate/{driver}")
def run_pit_simulation(
    race_id: int,
    driver: str,
    payload: SimulationRequest,
    db: Session = Depends(get_db),
):
    """Симулира общото състезателно време за 1-stop, 2-stop или 3-stop стратегия."""
    race = db.query(Race).filter(Race.id == race_id).first()
    if not race:
        raise HTTPException(status_code=404, detail="Състезанието не е намерено")

    laps = (
        db.query(Lap)
        .filter(Lap.race_id == race_id, Lap.driver == driver.upper())
        .order_by(Lap.lap_number)
        .all()
    )
    if not laps:
        raise HTTPException(status_code=404, detail="Няма обиколки за този пилот")

    stops_data = [s.model_dump() for s in payload.pit_stops]
    return simulate_strategy(race, laps, pit_stops=stops_data)