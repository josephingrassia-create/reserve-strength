"use client";

import { useState } from "react";
import { DAY_LABELS } from "@/lib/time";
import { api, type Workout } from "./api";
import { Banner, Photo } from "./Photo";

const PRESETS = [
  "45-minute lower body, easy on my knees",
  "Full body, I only have 30 minutes",
  "Upper body, gentle on shoulders",
  "Easy 30-minute full body",
];

export function Generate({
  profileId,
  todayDay,
  assignDay,
  onBack,
  onStarted,
}: {
  profileId: "mom" | "dad";
  todayDay: number;
  assignDay: number | null;
  onBack: () => void;
  onStarted: (sessionId: string) => void;
}) {
  const [prompt, setPrompt] = useState(assignDay == null ? PRESETS[0] : `${DAY_LABELS[assignDay]} strength workout, about 45 minutes`);
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function build(text: string) {
    setPrompt(text);
    setBusy("Making your workout…");
    setError("");
    setNote("");
    setWorkout(null);
    try {
      const data = await api<{ workout: Workout; note: string }>("/api/workouts/generate", {
        method: "POST",
        body: JSON.stringify({ profileId, prompt: text }),
      });
      setWorkout(data.workout);
      setNote(data.note || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not make a workout.");
    } finally {
      setBusy("");
    }
  }

  async function place(day: number) {
    if (!workout) return;
    setBusy("Saving the day…");
    setError("");
    try {
      await api("/api/schedule", {
        method: "PUT",
        body: JSON.stringify({ profileId, dayOfWeek: day, workoutId: workout.id }),
      });
      setNote(`Added to ${DAY_LABELS[day]}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add it to the week.");
    } finally {
      setBusy("");
    }
  }

  async function start() {
    if (!workout) return;
    setBusy("Starting…");
    try {
      const data = await api<{ session: { id: string } }>("/api/sessions", {
        method: "POST",
        body: JSON.stringify({ profileId, workoutId: workout.id }),
      });
      onStarted(data.session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start.");
      setBusy("");
    }
  }

  return (
    <section className="stack">
      <button className="btn ghost" type="button" onClick={onBack}>
        Back
      </button>
      <div>
        <h1>Make a workout</h1>
        <p className="muted">Say what you want in plain words. We will use your notes, your recent weights, and the machines you have photographed.</p>
      </div>
      <label className="field">
        What do you want today?
        <textarea id="prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} />
      </label>
      <button className="btn primary" type="button" disabled={Boolean(busy)} onClick={() => void build(prompt)}>
        {busy && !workout ? busy : "Build this workout"}
      </button>
      {PRESETS.map((preset) => (
        <button key={preset} className="btn ghost" type="button" disabled={Boolean(busy)} onClick={() => void build(preset)}>
          {preset}
        </button>
      ))}
      <Banner kind="bad">{error}</Banner>
      {busy && !error ? <p className="note">{busy}</p> : null}
      {note ? <p className="note">{note}</p> : null}
      {workout ? (
        <div className="stack">
          <div className="card stack">
            <h2>{workout.plan.title}</h2>
            <p>{workout.plan.summary}</p>
            <p className="muted">{workout.plan.safety}</p>
          </div>
          <h2>Warm-up</h2>
          {workout.plan.warmup.map((step) => (
            <article key={step.name} className="card stack">
              {step.equipmentId ? <Photo id={step.equipmentId} alt={step.name} /> : null}
              <h3>{step.name}</h3>
              <p>{step.detail}</p>
            </article>
          ))}
          <h2>Exercises</h2>
          {workout.plan.exercises.map((exercise) => (
            <article key={exercise.logKey} className="card stack">
              <Photo id={exercise.equipmentId} alt={exercise.useLabel || exercise.name} />
              <h3>{exercise.name}</h3>
              {exercise.useLabel ? <p>Use: {exercise.useLabel}</p> : null}
              <p className="muted">{exercise.muscles}</p>
              <p>
                {exercise.sets} sets of {exercise.reps} · rest {exercise.restSec} seconds
              </p>
              <p>{exercise.cues}</p>
            </article>
          ))}
          <h2>Cool-down</h2>
          {workout.plan.cooldown.map((step) => (
            <article key={step.name} className="card">
              <h3>{step.name}</h3>
              <p>{step.detail}</p>
            </article>
          ))}
          <button className="btn primary" type="button" disabled={Boolean(busy)} onClick={() => void start()}>
            Start now
          </button>
          <button className="btn green" type="button" disabled={Boolean(busy)} onClick={() => void place(assignDay ?? todayDay)}>
            {assignDay == null ? "Do this today" : `Add to ${DAY_LABELS[assignDay]}`}
          </button>
          <div className="stack">
            {DAY_LABELS.map((label, index) => (
              <button key={label} className="btn ghost small" type="button" disabled={Boolean(busy)} onClick={() => void place(index)}>
                Put on {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
