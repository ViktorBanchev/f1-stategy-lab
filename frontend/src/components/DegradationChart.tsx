import {
    ResponsiveContainer,
    ComposedChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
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

export function DegradationChart({ driver, team, stints }: Props) {
    // Обединяваме всички стинтове в една таблица по tyre_life за чист Tooltip
    const maxAge = Math.max(0, ...stints.flatMap((s) => s.points.map((p) => p.tyre_life)));

    const chartData = Array.from({ length: maxAge }, (_, idx) => {
        const age = idx + 1;
        const row: Record<string, number> = { tyre_life: age };

        for (const stint of stints) {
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
                        const color = COMPOUND_COLORS[s.compound] ?? "#94a3b8";
                        return (
                            <span key={s.stint} className={styles.badge}>
                                <span className={styles.dot} style={{ backgroundColor: color }} />
                                Stint {s.stint} ({s.compound}): {s.slope > 0 ? `+${s.slope}` : s.slope} s/lap
                            </span>
                        );
                    })}
                </div>
            </div>

            <div className={styles.chartWrapper}>
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#262b38" />
                        <XAxis
                            dataKey="tyre_life"
                            stroke="#9ca3af"
                            label={{ value: "Tyre Age (laps)", position: "insideBottom", offset: -5, fill: "#9ca3af" }}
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
                            contentStyle={{ backgroundColor: "#0f1117", borderColor: "#2f3646", color: "#f3f4f6" }}
                            labelFormatter={(age) => `Tyre Age: ${age} laps`}
                            formatter={(value: number, name: string) => [formatLapTime(value), name]}
                        />
                        <Legend verticalAlign="top" height={32} />

                        {stints.map((stint) => {
                            const color = COMPOUND_COLORS[stint.compound] ?? "#94a3b8";
                            return [
                                <Line
                                    key={`actual-${stint.stint}`}
                                    name={`Stint ${stint.stint} Actual (${stint.compound})`}
                                    dataKey={`actual_${stint.stint}`}
                                    stroke="none"
                                    dot={{ r: 4, fill: color, strokeWidth: 0 }}
                                    activeDot={{ r: 6 }}
                                    isAnimationActive={false}
                                />,
                                <Line
                                    key={`trend-${stint.stint}`}
                                    name={`Stint ${stint.stint} Trend`}
                                    dataKey={`trend_${stint.stint}`}
                                    stroke={color}
                                    strokeWidth={2.5}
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