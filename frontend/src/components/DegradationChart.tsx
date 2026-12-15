import { useEffect, useMemo, useState } from "react";
import {
    ResponsiveContainer,
    ComposedChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from "recharts";
import type { StintData } from "../types/f1";
import styles from "./DegradationChart.module.css";
import { formatLapTime } from "../utils/format";

interface Props {
    driver: string;
    team: string;
    stints: StintData[];
}

const COMPOUND_COLORS: Record<string, string> = {
    SOFT: "#ef4444",
    MEDIUM: "#eab308",
    HARD: "#f8fafc",
    INTERMEDIATE: "#22c55e",
    WET: "#3b82f6",
};

interface CustomTooltipProps {
    active?: boolean;
    label?: number;
    payload?: Array<{
        payload: Record<string, number>;
    }>;
    stints: StintData[];
    hiddenStints: Set<number>;
}

function CustomTooltip({ active, label, payload, stints, hiddenStints }: CustomTooltipProps) {
    if (!active || !payload || payload.length === 0) return null;

    const row = payload[0].payload;
    const rows = stints
        .filter((s) => !hiddenStints.has(s.stint))
        .map((s) => ({
            stint: s,
            actual: row[`actual_${s.stint}`],
            trend: row[`trend_${s.stint}`],
        }))
        .filter((r) => r.actual !== undefined || r.trend !== undefined);

    if (rows.length === 0) return null;

    return (
        <div className={styles.tooltip}>
            <div className={styles.tooltipTitle}>Tyre Age: {label} laps</div>
            {rows.map(({ stint, actual, trend }) => {
                const color = COMPOUND_COLORS[stint.compound] ?? "#94a3b8";
                return (
                    <div key={stint.stint} className={styles.tooltipRow}>
                        <span className={styles.dot} style={{ backgroundColor: color }} />
                        <span className={styles.tooltipLabel}>
                            S{stint.stint} ({stint.compound}):
                        </span>
                        <strong className={styles.tooltipValue}>
                            {actual !== undefined ? formatLapTime(actual) : "—"}
                        </strong>
                        {trend !== undefined && (
                            <span className={styles.tooltipTrend}>
                                (trend {formatLapTime(trend)})
                            </span>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

export function DegradationChart({ driver, team, stints }: Props) {
    const [hiddenStints, setHiddenStints] = useState<Set<number>>(new Set());

    // Нулираме филтрите при смяна на пилот или състезание
    useEffect(() => {
        setHiddenStints(new Set());
    }, [driver, stints]);

    const toggleStint = (stintNum: number) => {
        setHiddenStints((prev) => {
            const next = new Set(prev);
            if (next.has(stintNum)) next.delete(stintNum);
            else next.add(stintNum);
            return next;
        });
    };

    // Маркираме повторените смеси (напр. втори SOFT стинт -> пунктирана линия)
    const stintStyles = useMemo(() => {
        const seen = new Map<string, number>();
        const map = new Map<number, { color: string; isDashed: boolean }>();
        for (const s of stints) {
            const count = seen.get(s.compound) ?? 0;
            seen.set(s.compound, count + 1);
            map.set(s.stint, {
                color: COMPOUND_COLORS[s.compound] ?? "#94a3b8",
                isDashed: count > 0,
            });
        }
        return map;
    }, [stints]);

    const visibleStints = stints.filter((s) => !hiddenStints.has(s.stint));

    const maxAge = Math.max(
        0,
        ...visibleStints.flatMap((s) => s.points.map((p) => p.tyre_life))
    );

    const chartData = Array.from({ length: maxAge }, (_, idx) => {
        const age = idx + 1;
        const row: Record<string, number> = { tyre_life: age };

        for (const stint of visibleStints) {
            const point = stint.points.find((p) => p.tyre_life === age);
            if (point) {
                row[`actual_${stint.stint}`] = point.fuel_corrected_sec;
                row[`trend_${stint.stint}`] = point.predicted_sec;
            }
        }
        return row;
    });

    return (
        <section className={styles.card}>
            <div className={styles.header}>
                <h2 className={styles.title}>
                    Tyre Degradation — {driver} ({team})
                </h2>

                <div className={styles.badges}>
                    {stints.map((s) => {
                        const meta = stintStyles.get(s.stint)!;
                        const isHidden = hiddenStints.has(s.stint);
                        return (
                            <button
                                key={s.stint}
                                type="button"
                                onClick={() => toggleStint(s.stint)}
                                className={`${styles.badge} ${isHidden ? styles.badgeHidden : ""}`}
                                title={isHidden ? "Show stint" : "Hide stint"}
                            >
                                <span
                                    className={meta.isDashed ? styles.dotDashed : styles.dot}
                                    style={
                                        meta.isDashed
                                            ? { borderColor: meta.color }
                                            : { backgroundColor: meta.color }
                                    }
                                />
                                Stint {s.stint} ({s.compound}): {s.slope > 0 ? `+${s.slope}` : s.slope} s/lap
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className={styles.chartWrapper}>
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 10, right: 20, bottom: 15, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#262b38" />
                        <XAxis
                            dataKey="tyre_life"
                            stroke="#9ca3af"
                            label={{ value: "Tyre Age (laps)", position: "insideBottom", offset: -8, fill: "#9ca3af" }}
                        />
                        <YAxis
                            domain={["auto", "auto"]}
                            stroke="#9ca3af"
                            tickFormatter={(val: number) => {
                                const mins = Math.floor(val / 60);
                                const secs = (val % 60).toFixed(1).padStart(4, "0");
                                return `${mins}:${secs}`;
                            }}
                        />
                        <Tooltip
                            content={<CustomTooltip stints={stints} hiddenStints={hiddenStints} />}
                        />

                        {visibleStints.map((stint) => {
                            const { color, isDashed } = stintStyles.get(stint.stint)!;
                            return [
                                <Line
                                    key={`actual-${stint.stint}`}
                                    dataKey={`actual_${stint.stint}`}
                                    stroke="none"
                                    dot={
                                        isDashed
                                            ? { r: 3.5, fill: "#0f1117", stroke: color, strokeWidth: 2 }
                                            : { r: 3.5, fill: color, strokeWidth: 0 }
                                    }
                                    activeDot={{ r: 5 }}
                                    isAnimationActive={false}
                                />,
                                <Line
                                    key={`trend-${stint.stint}`}
                                    dataKey={`trend_${stint.stint}`}
                                    stroke={color}
                                    strokeWidth={2}
                                    strokeDasharray={isDashed ? "6 4" : undefined}
                                    connectNulls
                                    dot={false}
                                    isAnimationActive={false}
                                />,
                            ];
                        })}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
        </section>
    );
}
