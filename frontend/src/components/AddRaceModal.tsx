import { useState } from "react";
import { X } from "lucide-react";
import { ingestRace } from "../api/client";
import styles from "./AddRaceModal.module.css";

interface Props {
    onClose: () => void;
    onSuccess: (year: number, eventName: string) => void;
}

const TRACK_PRESETS = [
    { name: "Silverstone", fuel: 0.055, pit: 20.5 },
    { name: "Spa-Francorchamps", fuel: 0.065, pit: 21.5 },
    { name: "Monza", fuel: 0.05, pit: 23.5 },
    { name: "Interlagos", fuel: 0.05, pit: 21.0 },
    { name: "Suzuka", fuel: 0.055, pit: 22.5 },
    { name: "Bahrain", fuel: 0.055, pit: 22.5 },
];

export function AddRaceModal({ onClose, onSuccess }: Props) {
    const [year, setYear] = useState(2024);
    const [eventName, setEventName] = useState("Silverstone");
    const [fuelEffect, setFuelEffect] = useState(0.055);
    const [pitLoss, setPitLoss] = useState(20.5);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!eventName.trim()) return;

        setLoading(true);
        setError(null);
        try {
            await ingestRace({
                year,
                event_name: eventName.trim(),
                fuel_effect: fuelEffect,
                pit_loss: pitLoss,
            });
            onSuccess(year, eventName.trim());
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error loading race");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className={styles.overlay} onClick={() => !loading && onClose()}>
            <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
                <div className={styles.header}>
                    <h3 className={styles.title}>Load Race from FastF1</h3>
                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={onClose}
                        disabled={loading}
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className={styles.presets}>
                    {TRACK_PRESETS.map((p) => (
                        <button
                            key={p.name}
                            type="button"
                            className={styles.presetChip}
                            disabled={loading}
                            onClick={() => {
                                setEventName(p.name);
                                setFuelEffect(p.fuel);
                                setPitLoss(p.pit);
                            }}
                        >
                            {p.name}
                        </button>
                    ))}
                </div>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <div className={styles.row}>
                        <label className={styles.field}>
                            <span>Year</span>
                            <input
                                type="number"
                                min={2018}
                                max={2026}
                                value={year}
                                disabled={loading}
                                onChange={(e) => setYear(Number(e.target.value))}
                            />
                        </label>

                        <label className={styles.field}>
                            <span>Grand Prix</span>
                            <input
                                type="text"
                                value={eventName}
                                placeholder="e.g. Silverstone, Monza"
                                disabled={loading}
                                onChange={(e) => setEventName(e.target.value)}
                            />
                        </label>
                    </div>

                    <div className={styles.row}>
                        <label className={styles.field}>
                            <span>Fuel Effect (s/lap)</span>
                            <input
                                type="number"
                                step="0.005"
                                min={0.01}
                                max={0.2}
                                value={fuelEffect}
                                disabled={loading}
                                onChange={(e) => setFuelEffect(Number(e.target.value))}
                            />
                        </label>

                        <label className={styles.field}>
                            <span>Pit Loss (sec)</span>
                            <input
                                type="number"
                                step="0.5"
                                min={12}
                                max={35}
                                value={pitLoss}
                                disabled={loading}
                                onChange={(e) => setPitLoss(Number(e.target.value))}
                            />
                        </label>
                    </div>

                    {error && <div className={styles.error}>{error}</div>}

                    <button type="submit" className={styles.submitBtn} disabled={loading}>
                        {loading ? "Downloading telemetry (15–30s)..." : "Load Race"}
                    </button>
                </form>
            </div>
        </div>
    );
}
