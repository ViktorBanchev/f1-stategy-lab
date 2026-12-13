import type { Race, DriverInfo, DriverAnalysis, PitStopInput, SimulationResult } from "../types/f1";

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
    pitStops: PitStopInput[]
): Promise<SimulationResult> {
    const res = await fetch(`${API_BASE}/races/${raceId}/simulate/${driver}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pit_stops: pitStops }),
    });
    if (!res.ok) throw new Error("Грешка при симулацията");
    return res.json();
}