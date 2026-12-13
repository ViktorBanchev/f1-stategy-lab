import os
from pathlib import Path
import fastf1
# import pandas as pd
from dotenv import load_dotenv
from sqlalchemy.orm import Session

from .database import SessionLocal
from .models import Race, Lap

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(dotenv_path=ROOT_DIR / ".env")

CACHE_DIR = ROOT_DIR / "backend" / "cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
fastf1.Cache.configure(cache_dir=str(CACHE_DIR))

f1_user = os.getenv("F1_USERNAME")
f1_pass = os.getenv("F1_PASSWORD")
if f1_user and f1_pass and hasattr(fastf1, "set_log_level"):
    os.environ["FASTF1_USERNAME"] = f1_user
    os.environ["FASTF1_PASSWORD"] = f1_pass

def ingest_race(
    year: int,
    event_name: str,
    fuel_effect: float = 0.055,
    pit_loss: float = 23.5,
) -> None:
    print(f"Loading event {event_name} from FastF1...")
    session = fastf1.get_session(year, event_name, "R")
    session.load(telemetry=False, weather=False, messages=False)

    total_laps = int(session.total_laps)

    db: Session = SessionLocal()
    try:
        existing_race = (
            db.query(Race)
            .filter(Race.year == year, Race.event_name == event_name)
            .first()
        )
        if existing_race:
            print(f"Found existing race: {existing_race} (ID={existing_race.id}). Overwriting existing race...")
            db.delete(existing_race)
            db.commit()

        race = Race(
            year=year,
            event_name=event_name,
            total_laps=total_laps,
            fuel_effect=fuel_effect,
            pit_loss=pit_loss,
        )
        db.add(race)
        db.flush()

        laps_df = session.laps.pick_quicklaps().pick_track_status("1").copy()

        laps_df = laps_df.dropna(
            subset=["LapTime", "Compound", "TyreLife", "Stint", "Driver", "Team"]
        )

        laps_df["LapTimeSec"] = laps_df["LapTime"].dt.total_seconds()
        laps_remaining = total_laps - laps_df["LapNumber"]
        laps_df["FuelCorrectedSec"] = laps_df["LapTimeSec"] - (laps_remaining * fuel_effect)

        lap_objects = []
        for row in laps_df.itertuples(index=False):
            lap_objects.append(
                Lap(
                    race_id=race.id,
                    driver=str(row.Driver),
                    team=str(row.Team),
                    lap_number=int(row.LapNumber),
                    stint=int(row.Stint),
                    compound=str(row.Compound),
                    tyre_life=int(row.TyreLife),
                    lap_time_sec=round(float(row.LapTimeSec), 4),
                    fuel_corrected_sec=round(float(row.FuelCorrectedSec), 4),
                    track_status=str(row.TrackStatus),
                    is_accurate=bool(getattr(row, "IsAccurate", True)),
                )
            )

        db.bulk_save_objects(lap_objects)
        db.commit()

        print(f"{len(lap_objects)} laps added to race {event_name} {year}")

    except Exception as e:
        db.rollback()
        print(f"Erorr: {e}")
        raise
    finally:
        db.close()

if __name__ == "__main__":
    ingest_race(year=2024, event_name="Monza", fuel_effect=0.05, pit_loss=23.5)