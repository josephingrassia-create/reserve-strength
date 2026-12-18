"use client";

import { useEffect, useState } from "react";
import type { WorkoutPlan } from "@/lib/types";
import { api } from "./api";
import { Banner, Photo } from "./Photo";

type Day = {
  id: string;
  label: string;
  title: string;
  durationMin: number;
  dateKey: string;
  completedAt: string | null;
  plan: WorkoutPlan;
  dayOfWeek: number;
};

export function WorkoutDetail({
  profileId,
  week,
  workoutId,
  onClose,
  onStart,
  onSchedule,
}: {
  profileId: "mom" | "dad";
  week: number;
  workoutId: string;
  onClose: () => void;
  onStart: (workoutId: string, tweak?: "knee" | "short" | "shoulder") => void;
  onSchedule: () => void;
}) {
  const [day, setDay] = useState<Day | null>(null);
  const [plateau, setPlateau] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [swapKey, setSwapKey] = useState<string | null>(null);

  useEffect(() => {
    api<{ program: null | { days: Day[]; plateau: string[] } }>(`/api/programs?profileId=${profileId}&week=${week}`)
      .then((payload) => {
        setDay(payload.program?.days.find((item) => item.id === workoutId) ?? null);
        setPlateau(payload.program?.plateau ?? []);
      })
      .catch((err: Error) => setError(err.message));
  }, [profileId, week, workoutId]);

  async function swap(name: string) {
    if (!day || !swapKey) return;
    setBusy(true);
    try {
      await api("/api/programs/swap", {
        method: "POST",
        body: JSON.stringify({
          profileId,
          weekNumber: week,
          dayOfWeek: day.dayOfWeek,
          logKey: swapKey,
          name,
          equipmentId: null,
          muscles: "Full body",
          cues: "Move slowly. Stop with a few reps still in you.",
          scope: "once",
        }),
      });
      const payload = await api<{ program: null | { days: Day[] } }>(`/api/programs?profileId=${profileId}&week=${week}`);
      setDay(payload.program?.days.find((item) => item.dayOfWeek === day.dayOfWeek) ?? null);
      setSwapKey(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not swap that move.");
    } finally {
      setBusy(false);
    }
  }

  if (!day) return <section className="stack"><button className="btn ghost" type="button" onClick={onClose}>Close</button><Banner>{error || "Opening workout…"}</Banner></section>;

  const equipment = [...new Set(day.plan.exercises.map((item) => item.useLabel || (item.equipmentId ? item.name : "Dumbbells")))].slice(0, 4);
  const dateBits = day.dateKey ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day.dateKey}T12:00:00Z`)) : "";

  return (
    <section className="stack" style={{ paddingBottom: 92 }}>
      <div className="ladder-top">
        <button className="swap-dot" type="button" onClick={onClose} aria-label="Close">✕</button>
        <button className="swap-dot" type="button" aria-label="More">•••</button>
      </div>
      <p className="muted">{day.label} • {dateBits} • {day.durationMin} min</p>
      <h1 style={{ textTransform: "uppercase" }}>{day.title.replace(/ · Week \d$/, "")}</h1>
      {day.completedAt ? <p className="note">Completed {new Date(day.completedAt).toLocaleString()}</p> : null}
      <p><strong>{equipment.join(" • ")}</strong></p>
      <div className="row-actions">
        <button className="btn ghost small" type="button" onClick={onSchedule}>Schedule</button>
        <button className="btn ghost small" type="button" onClick={() => onStart(day.id, "knee")}>Modify</button>
      </div>
      <Banner kind="bad">{error}</Banner>
      {day.plan.exercises.some((item) => plateau.includes(item.name)) ? (
        <div className="note">This weight has stayed the same for 3 sessions. Add a little if the last reps feel easy.</div>
      ) : null}
      <h2>WARM UP</h2>
      {day.plan.warmup.map((step) => <p key={step.name}><strong>{step.name}.</strong> {step.detail}</p>)}
      <h2>MAIN STRENGTH</h2>
      {day.plan.exercises.map((exercise, index) => (
        <div key={exercise.logKey}>
          <div className="ex-row">
            <Photo id={exercise.equipmentId} alt={exercise.name} />
            <div>
              <div><span className="sets-yellow">{exercise.sets}x</span><strong>{exercise.name}</strong></div>
              <div className="muted">{exercise.muscles} • Reps {exercise.reps}</div>
            </div>
            <button className="swap-dot" type="button" aria-label={`Swap ${exercise.name}`} onClick={() => setSwapKey(exercise.logKey)}>⇄</button>
          </div>
          {index < day.plan.exercises.length - 1 ? (
            <p className="muted">{exercise.sets}x Rest • {exercise.restSec} sec</p>
          ) : null}
        </div>
      ))}
      <h2>COOL DOWN</h2>
      {day.plan.cooldown.map((step) => <p key={step.name}><strong>{step.name}.</strong> {step.detail}</p>)}
      <div className="start-bar">
        <button className="btn primary" type="button" onClick={() => onStart(day.id)}>START WORKOUT</button>
      </div>
      {swapKey ? (
        <div className="sheet" role="dialog" aria-label="Swap exercise">
          <div className="panel stack">
            <h2>Swap this move</h2>
            {["Sit to stand", "Glute bridge", "Incline push-up", "Dumbbell row"].map((name) => (
              <button key={name} className="btn ghost" type="button" disabled={busy} onClick={() => void swap(name)}>{name}</button>
            ))}
            <button className="btn ghost" type="button" onClick={() => setSwapKey(null)}>Close</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
