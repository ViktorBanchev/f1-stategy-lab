import { useEffect, useState } from "react";
import { fetchOptimalStrategies } from "../api/client";
import type { OptimizationResult, OptimalStrategy } from "../types/f1";
import styles from "./OptimalStrategies.module.css";

interface Props {
    raceId: number;
    driver: string;
    onApplyStrategy: (strategy: OptimalStrategy) => void;
}

const COMPOUND_COLORS: Record<string, string> = {
    SOFT: "#ef4444",
    MEDIUM: "#eab308",
    HARD: "#f8fafc",
};

const SOURCE_LABELS: Record<string, string> = {
    actual: "Actual",
    actual_short: "Actual (short)",
    teammate_delta: "Teammate Δ",
    field_delta: "Field Δ",
    theoretical: "Theoretical",
};

function formatRaceTime(totalSec: number): string {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = (totalSec % 60).toFixed(2).padStart(5, "0");
    return `${hrs}h ${mins}m ${secs}s`;
}

export function OptimalStrategies({ raceId, driver, onApplyStrategy }: Props) {
    const [data, setData] = useState<OptimizationResult | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        setLoading(true);
        fetchOptimalStrategies(raceId, driver)
            .then(setData)
            .finally(() => setLoading(false));
    }, [raceId, driver]);

    if (loading || !data) {
        return (
            <section className={styles.card}>
                <p className={styles.loading}>Calculating optimal strategies...</p>
            </section>
        );
    }

    return (
        <section className={styles.card}>
            <div className={styles.header}>
                <div>
                    <h2 className={styles.title}>Optimal Strategies — {driver}</h2>
                    <span className={styles.subtitle}>
                        Evaluated {data.evaluated_count} legal 1-stop &amp; 2-stop combinations
                    </span>
                </div>

                <div className={styles.models}>
                    {Object.entries(data.models_used).map(([comp, model]) => (
                        <div key={comp} className={styles.modelChip}>
                            <span
                                className={styles.dot}
                                style={{ backgroundColor: COMPOUND_COLORS[comp] ?? "#94a3b8" }}
                            />
                            <strong>{comp}</strong>
                            <span className={styles.deg}>+{model.deg} s/lap</span>
                            <span className={styles.source}>{SOURCE_LABELS[model.source] ?? model.source}</span>
                        </div>
                    ))}
                </div>
            </div>

            <div className={styles.grid}>
                {data.top_strategies.map((strat, idx) => (
                    <div key={idx} className={styles.strategyCard}>
                        <div className={styles.rankRow}>
                            <span className={styles.rank}>#{idx + 1}</span>
                            <span className={styles.stopsBadge}>{strat.stops_count}-Stop</span>
                            <span className={styles.delta}>
                                {strat.delta_to_best_sec === 0 ? "FASTEST" : `+${strat.delta_to_best_sec.toFixed(2)}s`}
                            </span>
                        </div>

                        <div className={styles.time}>{formatRaceTime(strat.total_time_sec)}</div>

                        <div className={styles.sequence}>
                            <span
                                className={styles.compoundPill}
                                style={{ borderColor: COMPOUND_COLORS[strat.start_compound] }}
                            >
                                {strat.start_compound}
                            </span>
                            {strat.pit_stops.map((stop, sIdx) => (
                                <span key={sIdx} className={styles.step}>
                                    <span className={styles.arrow}>→ L{stop.lap} →</span>
                                    <span
                                        className={styles.compoundPill}
                                        style={{ borderColor: COMPOUND_COLORS[stop.compound] }}
                                    >
                                        {stop.compound}
                                    </span>
                                </span>
                            ))}
                        </div>

                        <button
                            type="button"
                            className={styles.applyBtn}
                            onClick={() => onApplyStrategy(strat)}
                        >
                            Apply to Simulator
                        </button>
                    </div>
                ))}
            </div>
        </section>
    );
}
