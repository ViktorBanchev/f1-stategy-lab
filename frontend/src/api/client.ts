import type { Race, DriverInfo, DriverAnalysis, PitStopInput, SimulationResult, OptimizationResult } from "../types/f1";

const API_BASE = "http://127.0.0.1:8000/api";

export async function fetchRaces(): Promise<Race[]> {
    const res = await fetch(`${API_BASE}/races`);
    if (!res.ok) throw new Error("Грешка при зареждане на състезанията");
    return res.json();
}

export async function fetchDrivers(raceId: number): Promise<DriverInfo[]> {
    const res = await fetch(`${API_BASE}/races/${raceId}/drivers`);
    if (!res.ok) throw new Error("Грешка при зареждане на пилотите");
    return res.json();
}

export async function fetchDriverAnalysis(raceId: number, driver: string): Promise<DriverAnalysis> {
    const res = await fetch(`${API_BASE}/races/${raceId}/analysis/${driver}`);
    if (!res.ok) throw new Error("Грешка при зареждане на анализа");
    return res.json();
}

export async function runSimulation(
    raceId: number,
    driver: string,
    pitStops: PitStopInput[],
    startCompound?: string
): Promise<SimulationResult> {
    const res = await fetch(`${API_BASE}/races/${raceId}/simulate/${driver}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            pit_stops: pitStops,
            start_compound: startCompound ?? null,
        }),
    });
    if (!res.ok) throw new Error("Failed to run simulation");
    return res.json();
}


export async function fetchOptimalStrategies(
    raceId: number,
    driver: string
): Promise<OptimizationResult> {
    const res = await fetch(`${API_BASE}/races/${raceId}/optimize/${driver}`);
    if (!res.ok) throw new Error("Failed to fetch optimal strategies");
    return res.json();
}

export interface IngestRacePayload {
    year: number;
    event_name: string;
    fuel_effect: number;
    pit_loss: number;
}

export async function ingestRace(payload: IngestRacePayload): Promise<{ status: string; event: string }> {
    const res = await fetch(`${API_BASE}/races/ingest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to load race from FastF1");
    }
    return res.json();
}
