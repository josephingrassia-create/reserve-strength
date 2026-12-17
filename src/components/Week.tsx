"use client";

import { useEffect, useState } from "react";
import { api, type WeekData } from "./api";
import { Banner } from "./Photo";

export function Week({
  profileId,
  onGenerateFor,
}: {
  profileId: "mom" | "dad";
  onGenerateFor: (day: number) => void;
}) {
  const [week, setWeek] = useState<WeekData | null>(null);
  const [error, setError] = useState("");
  const [day, setDay] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  function load() {
    return api<WeekData>(`/api/week?profileId=${profileId}`)
      .then(setWeek)
      .catch((err: Error) => setError(err.message));
  }

  useEffect(() => {
    void load();
  }, [profileId]);

  async function assign(workoutId: string) {
    if (day == null) return;
    setBusy(true);
    setError("");
    try {
      const next = await api<WeekData>("/api/schedule", {
        method: "PUT",
        body: JSON.stringify({ profileId, dayOfWeek: day, workoutId }),
      });
      setWeek(next);
      setDay(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the day.");
    } finally {
      setBusy(false);
    }
  }

  async function rest() {
    if (day == null) return;
    setBusy(true);
    try {
      const next = await api<WeekData>(`/api/schedule?profileId=${profileId}&day=${day}`, { method: "DELETE" });
      setWeek(next);
      setDay(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear the day.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(workoutId: string) {
    setBusy(true);
    try {
      await api(`/api/workouts/${workoutId}?profileId=${profileId}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove it.");
    } finally {
      setBusy(false);
    }
  }

  const picked = week?.days.find((item) => item.dayOfWeek === day);

  return (
    <section className="stack">
      <div>
        <h1>This week</h1>
        <p className="muted">Tap a day to put a workout on it. One workout a day keeps the week easy to read.</p>
      </div>
      <Banner kind="bad">{error}</Banner>
      {week?.days.map((item) => (
        <button
          key={item.dayOfWeek}
          className={item.dayOfWeek === week.today ? "day today" : "day"}
          type="button"
          onClick={() => setDay(item.dayOfWeek)}
        >
          <strong>
            {item.label}
            {item.dayOfWeek === week.today ? " · today" : ""}
          </strong>
          <span className="muted">{item.workout ? `${item.workout.title} · ${item.workout.durationMin} min` : "Rest day · tap to add"}</span>
        </button>
      ))}
      {week && week.saved.length > 0 ? (
        <div className="stack">
          <h2>Saved workouts</h2>
          {week.saved.map((workout) => (
            <div key={workout.id} className="card stack">
              <strong>{workout.title}</strong>
              <span className="muted">
                {workout.durationMin} min · {workout.exerciseCount} exercises
              </span>
              <button className="btn ghost small" type="button" disabled={busy} onClick={() => remove(workout.id)}>
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {picked ? (
        <div className="sheet" role="dialog" aria-label={`Plan ${picked.label}`}>
          <div className="panel stack">
            <h2>{picked.label}</h2>
            <button className="btn ghost" type="button" disabled={busy} onClick={() => onGenerateFor(picked.dayOfWeek)}>
              Make a new workout
            </button>
            <button className="btn ghost" type="button" disabled={busy} onClick={() => void rest()}>
              Rest day
            </button>
            {(week?.saved ?? []).map((workout) => (
              <button key={workout.id} className="btn green" type="button" disabled={busy} onClick={() => assign(workout.id)}>
                {workout.title}
              </button>
            ))}
            <button className="btn primary" type="button" onClick={() => setDay(null)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
