from sqlalchemy import Column, Integer, String, Float, Boolean, UniqueConstraint, ForeignKey
from sqlalchemy.orm import relationship
from .database import Base

class Race(Base):
    __tablename__ = "races"

    id = Column(Integer, primary_key=True, index=True)
    year = Column(Integer, nullable=False)
    event_name = Column(String, nullable=False)
    total_laps = Column(Integer, nullable=False)
    fuel_effect = Column(Float, default=0.055)
    pit_loss = Column(Float, default=23.5)

    __table_args__ = (UniqueConstraint('year', 'event_name', name='uix_year_event'),)

    laps = relationship("Lap", back_populates="race", cascade="all, delete-orphan")

class Lap(Base):
    __tablename__ = "laps"

    id = Column(Integer, primary_key=True, index=True)
    race_id = Column(Integer, ForeignKey('races.id'), nullable=False, index=True)

    driver = Column(String(3), nullable=False, index=True)
    team = Column(String, nullable=False)
    lap_number = Column(Integer, nullable=False)
    stint = Column(Integer, nullable=False)
    compound = Column(String, nullable=False)
    tyre_life = Column(Integer, nullable=False)

    lap_time_sec = Column(Float, nullable=False)
    fuel_corrected_sec = Column(Float, nullable=False)
    track_status = Column(String, nullable=False)
    is_accurate = Column(Boolean, default=True)
    is_fresh = Column(Boolean, default=True)

    race = relationship("Race", back_populates="laps")