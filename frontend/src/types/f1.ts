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

export interface PitStopInput {
    lap: number;
    compound: string;
    tyre_age?: number;
}

export interface CompoundModel {
    base: number;
    deg: number;
    source: "actual" | "actual_short" | "teammate_delta" | "field_delta" | "theoretical";
}

export interface OptimalStrategy {
    stops_count: number;
    start_compound: string;
    pit_stops: PitStopInput[];
    total_time_sec: number;
    delta_to_best_sec: number;
}

export interface OptimizationResult {
    driver: string;
    models_used: Record<string, CompoundModel>;
    evaluated_count: number;
    top_strategies: OptimalStrategy[];
}
