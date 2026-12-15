import { useEffect, useState } from "react";
import { fetchRaces, fetchDrivers, fetchDriverAnalysis } from "./api/client";
import type { Race, DriverInfo, DriverAnalysis, OptimalStrategy } from "./types/f1";
import { DegradationChart } from "./components/DegradationChart";
import { OptimalStrategies } from "./components/OptimalStrategies";
import { StrategySimulator } from "./components/StrategySimulator";
import styles from "./App.module.css";
import { AddRaceModal } from "./components/AddRaceModal";

export function App() {
  const [races, setRaces] = useState<Race[]>([]);
  const [selectedRace, setSelectedRace] = useState<Race | null>(null);
  const [drivers, setDrivers] = useState<DriverInfo[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<string>("LEC");
  const [analysis, setAnalysis] = useState<DriverAnalysis | null>(null);
  const [appliedStrategy, setAppliedStrategy] = useState<OptimalStrategy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  useEffect(() => {
    fetchRaces()
      .then((data) => {
        setRaces(data);
        if (data.length > 0) setSelectedRace(data[0]);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selectedRace) return;
    fetchDrivers(selectedRace.id)
      .then((list) => {
        setDrivers(list);
        if (list.length > 0 && !list.some((d) => d.driver === selectedDriver)) {
          setSelectedDriver(list[0].driver);
        }
      })
      .catch((err) => setError(err.message));
  }, [selectedRace]);

  useEffect(() => {
    if (!selectedRace || !selectedDriver) return;
    setAppliedStrategy(null);
    fetchDriverAnalysis(selectedRace.id, selectedDriver)
      .then((data) => {
        setAnalysis(data);
        setError(null);
      })
      .catch((err) => setError(err.message));
  }, [selectedRace, selectedDriver]);


  const handleRaceAdded = (year: number, eventName: string) => {
    setIsAddModalOpen(false);
    fetchRaces()
      .then((data) => {
        setRaces(data);
        const added = data.find(
          (r) => r.year === year && r.event_name.toLowerCase() === eventName.toLowerCase()
        );
        if (added) setSelectedRace(added);
      })
      .catch((err) => setError(err.message));
  };

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <header className={styles.navbar}>
          <div className={styles.brand}>
            <span className={styles.accentBar} />
            <h1 className={styles.heading}>Strategy Panel</h1>
          </div>

          <div className={styles.controls}>
            <button
              type="button"
              className={styles.select}
              style={{ cursor: "pointer" }}
              onClick={() => setIsAddModalOpen(true)}
            >
              + Load Race
            </button>

            <select
              className={styles.select}
              value={selectedRace?.id ?? ""}
              onChange={(e) => {
                const found = races.find((r) => r.id === Number(e.target.value));
                if (found) setSelectedRace(found);
              }}
            >
              {races.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.year} {r.event_name} ({r.total_laps} laps)
                </option>
              ))}
            </select>

            <select
              className={styles.select}
              value={selectedDriver}
              onChange={(e) => setSelectedDriver(e.target.value)}
            >
              {drivers.map((d) => (
                <option key={d.driver} value={d.driver}>
                  {d.driver} — {d.team}
                </option>
              ))}
            </select>
          </div>
        </header>

        {error && <div className={styles.status}>{error}</div>}

        {analysis && selectedRace && (
          <>
            <DegradationChart
              driver={analysis.driver}
              team={analysis.team}
              stints={analysis.stints}
            />
            <OptimalStrategies
              raceId={selectedRace.id}
              driver={analysis.driver}
              onApplyStrategy={setAppliedStrategy}
            />
            <StrategySimulator
              raceId={selectedRace.id}
              totalLaps={selectedRace.total_laps}
              driver={analysis.driver}
              appliedStrategy={appliedStrategy}
            />
          </>
        )}
      </div>

      {isAddModalOpen && (
        <AddRaceModal
          onClose={() => setIsAddModalOpen(false)}
          onSuccess={handleRaceAdded}
        />
      )}

    </div>
  );
}

export default App;
