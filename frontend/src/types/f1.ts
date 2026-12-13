export interface Race {
    id: number;
    year: number;
    event_name: string;
    total_laps: number;
    fuel_effect: number;
    pit_loss: number;
}

export interface DriverInfo {
    driver: string;
    team: string;
}

export interface LapPoint {
    lap_number: number;
    tyre_life: number;
    raw_sec: number;
    fuel_corrected_sec: number;
    predicted_sec: number;
}

export interface StintData {
    stint: number;
    compound: string;
    laps_count: number;
    slope: number;
    intercept: number;
    points: LapPoint[];
}

export interface DriverAnalysis {
    race_id: number;
    driver: string;
    team: string;
    stints: StintData[];
}

export interface PitStopInput {
    lap: number;
    compound: string;
}

export interface SimulatedLap {
    lap: number;
    compound: string;
    tyre_age: number;
    simulated_sec: number;
    cumulative_sec: number;
}

export interface SimulationResult {
    stops_count: number;
    pit_stops: PitStopInput[];
    total_race_time_sec: number;
    laps: SimulatedLap[];
}