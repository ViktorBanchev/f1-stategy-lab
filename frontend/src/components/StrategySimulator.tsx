import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
    ResponsiveContainer,
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ReferenceLine,
} from "recharts";
import { runSimulation } from "../api/client";
import type { PitStopInput, SimulationResult, OptimalStrategy } from "../types/f1";
import styles from "./StrategySimulator.module.css";

interface Props {
    raceId: number;
    totalLaps: number;
    driver: string;
    appliedStrategy?: OptimalStrategy | null;
}

function formatRaceTime(totalSec: number): string {
    const hours = Math.floor(totalSec / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = (totalSec % 60).toFixed(2).padStart(5, "0");
    return hours > 0 ? `${hours}h ${minutes}m ${seconds}s` : `${minutes}m ${seconds}s`;
}

function formatLapTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = (seconds % 60).toFixed(3).padStart(6, "0");
    return mins > 0 ? `${mins}:${secs}` : `${secs}s`;
}

export function StrategySimulator({ raceId, totalLaps, driver, appliedStrategy }: Props) {
    const [startCompound, setStartCompound] = useState<string | undefined>(undefined);
    const [pitStops, setPitStops] = useState<PitStopInput[]>([
        { lap: Math.round(totalLaps * 0.42), compound: "HARD" },
    ]);
    const [result, setResult] = useState<SimulationResult | null>(null);

    useEffect(() => {
        if (!appliedStrategy) {
            setStartCompound(undefined);
            return;
        }
        setStartCompound(appliedStrategy.start_compound);
        setPitStops(
            appliedStrategy.pit_stops.map((s) => ({
                lap: s.lap,
                compound: s.compound,
                tyre_age: s.tyre_age,
            }))
        );
    }, [appliedStrategy]);

    useEffect(() => {
        let active = true;
        runSimulation(raceId, driver, pitStops, startCompound)
            .then((data) => {
                if (active) setResult(data);
            })
            .catch(console.error);
        return () => {
            active = false;
        };
    }, [raceId, driver, pitStops, startCompound]);

    const updateStop = (index: number, patch: Partial<PitStopInput>) => {
        setPitStops((prev) =>
            prev.map((stop, i) => (i === index ? { ...stop, ...patch } : stop))
        );
    };

    const addStop = () => {
        const lastLap = pitStops[pitStops.length - 1]?.lap ?? 15;
        const nextLap = Math.min(totalLaps - 3, lastLap + 15);
        setPitStops((prev) => [...prev, { lap: nextLap, compound: "HARD" }]);
    };

    const removeStop = (index: number) => {
        setPitStops((prev) => prev.filter((_, i) => i !== index));
    };

    return (
        <section className={styles.card}>
            <div className={styles.topBar}>
                <h2 className={styles.title}>What-If Pit Strategy Simulator — {driver}</h2>
                {result && (
                    <div className={styles.totalBox}>
                        <span className={styles.totalLabel}>Simulated Race Time</span>
                        <span className={styles.totalValue}>
                            {formatRaceTime(result.total_race_time_sec)} ({result.total_race_time_sec.toFixed(2)}s)
                        </span>
                    </div>
                )}
            </div>

            <div className={styles.stopsList}>
                <div className={styles.stopRow}>
                    <span className={styles.stopLabel}>Start Tyre</span>
                    <select
                        value={startCompound ?? ""}
                        className={styles.select}
                        onChange={(e) => setStartCompound(e.target.value || undefined)}
                    >
                        <option value="">Actual (Default)</option>
                        <option value="SOFT">SOFT</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="HARD">HARD</option>
                    </select>
                </div>

                {pitStops.map((stop, idx) => (
                    <div key={idx} className={styles.stopRow}>
                        <span className={styles.stopLabel}>
                            Stop {idx + 1}: Lap {stop.lap}
                        </span>

                        <input
                            type="range"
                            min={3}
                            max={totalLaps - 2}
                            value={stop.lap}
                            className={styles.slider}
                            onChange={(e) => updateStop(idx, { lap: Number(e.target.value) })}
                        />

                        <select
                            value={stop.compound}
                            className={styles.select}
                            onChange={(e) => updateStop(idx, { compound: e.target.value })}
                        >
                            <option value="SOFT">SOFT</option>
                            <option value="MEDIUM">MEDIUM</option>
                            <option value="HARD">HARD</option>
                        </select>

                        <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => removeStop(idx)}
                            title="Remove pit stop"
                        >
                            <Trash2 size={15} />
                        </button>
                    </div>
                ))}

                {pitStops.length < 3 && (
                    <button type="button" className={styles.addBtn} onClick={addStop}>
                        <Plus size={15} /> Add Pit Stop
                    </button>
                )}
            </div>

            {result && (
                <div className={styles.chartWrapper}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={result.laps} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#262b38" />
                            <XAxis dataKey="lap" stroke="#9ca3af" />
                            <YAxis
                                domain={["auto", "auto"]}
                                stroke="#9ca3af"
                                tickFormatter={(val: number) => {
                                    const mins = Math.floor(val / 60);
                                    const secs = (val % 60).toFixed(0).padStart(2, "0");
                                    return `${mins}:${secs}`;
                                }}
                            />
                            <Tooltip
                                contentStyle={{ backgroundColor: "#0f1117", borderColor: "#2f3646", color: "#f3f4f6" }}
                                formatter={(val: number) => [formatLapTime(val), "Lap Time"]}
                            />
                            {pitStops.map((stop, i) => (
                                <ReferenceLine
                                    key={i}
                                    x={stop.lap}
                                    stroke="#e10600"
                                    strokeDasharray="4 4"
                                    label={{ value: `PIT ${i + 1}`, fill: "#e10600", fontSize: 11 }}
                                />
                            ))}
                            <Line
                                type="monotone"
                                dataKey="simulated_sec"
                                stroke="#38bdf8"
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            )}
        </section>
    );
}
