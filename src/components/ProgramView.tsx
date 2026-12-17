"use client";

import { useEffect, useState } from "react";
import { DAY_LABELS } from "@/lib/time";
import type { Equipment, WorkoutExercise, WorkoutPlan } from "@/lib/types";
import { api } from "./api";
import { Banner, Photo } from "./Photo";

type DayCard = {
  dayOfWeek: number;
  label: string;
  id: string;
  title: string;
  durationMin: number;
  plan: WorkoutPlan;
};

type ProgramPayload = {
  program: null | {
    id: string;
    title: string;
    currentWeek: number;
    complete: boolean;
    viewingWeek: number;
    cue: string;
    days: DayCard[];
  };
};

const BODYWEIGHT = [
  { name: "Sit to stand", equipmentId: null, muscles: "Quads and glutes", cues: "Use a bench. Stand tall, then sit with control." },
  { name: "Glute bridge", equipmentId: null, muscles: "Glutes", cues: "Lie on your back. Lift the hips, pause, and lower slowly." },
  { name: "Incline push-up", equipmentId: null, muscles: "Chest", cues: "Hands on a wall or bench. Keep the body in one line." },
];

export function ProgramView({
  profileId,
  onBuild,
  onStart,
}: {
  profileId: "mom" | "dad";
  onBuild: () => void;
  onStart: (workoutId: string) => void;
}) {
  const [data, setData] = useState<ProgramPayload | null>(null);
  const [week, setWeek] = useState(1);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [swap, setSwap] = useState<{ day: number; exercise: WorkoutExercise } | null>(null);
  const [moveFrom, setMoveFrom] = useState<number | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);

  useEffect(() => {
    api<{ equipment: Equipment[] }>("/api/equipment")
      .then((payload) => setEquipment(payload.equipment))
      .catch(() => undefined);
    api<ProgramPayload>(`/api/programs?profileId=${profileId}&week=1`)
      .then(async (payload) => {
        const current = payload.program?.currentWeek ?? 1;
        setWeek(current);
        if (payload.program && current !== 1) {
          setData(await api<ProgramPayload>(`/api/programs?profileId=${profileId}&week=${current}`));
        } else {
          setData(payload);
        }
      })
      .catch((err: Error) => setError(err.message));
  }, [profileId]);

  async function showWeek(next: number) {
    setWeek(next);
    setOpenDay(null);
    setBusy(true);
    try {
      setData(await api<ProgramPayload>(`/api/programs?profileId=${profileId}&week=${next}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open that week.");
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const payload = await api<ProgramPayload>("/api/programs/next", { method: "POST", body: JSON.stringify({ profileId }) });
      setData(payload);
      setWeek(1);
      setInfo("Next 6-week block is ready. Week 1 of 6 starts today.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh the program.");
    } finally {
      setBusy(false);
    }
  }

  async function adjust(day: DayCard, exercise: WorkoutExercise, patch: { sets?: number; restSec?: number; reps?: string }) {
    setBusy(true);
    setError("");
    try {
      const payload = await api<ProgramPayload>("/api/programs/adjust", {
        method: "POST",
        body: JSON.stringify({
          profileId,
          weekNumber: week,
          dayOfWeek: day.dayOfWeek,
          logKey: exercise.logKey,
          sets: patch.sets ?? exercise.sets,
          restSec: patch.restSec ?? exercise.restSec,
          reps: patch.reps ?? exercise.reps,
          scope: "forward",
        }),
      });
      setData(payload);
      setInfo("Updated for this week and the weeks still ahead.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update that.");
    } finally {
      setBusy(false);
    }
  }

  async function applySwap(choice: { name: string; equipmentId: string | null; muscles: string; cues: string }) {
    if (!swap) return;
    setBusy(true);
    try {
      const payload = await api<ProgramPayload>("/api/programs/swap", {
        method: "POST",
        body: JSON.stringify({
          profileId,
          weekNumber: week,
          dayOfWeek: swap.day,
          logKey: swap.exercise.logKey,
          ...choice,
          scope: "forward",
        }),
      });
      setData(payload);
      setSwap(null);
      setInfo(`Swapped in ${choice.name} for this week and the weeks ahead.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not swap that move.");
    } finally {
      setBusy(false);
    }
  }

  async function move(toDay: number) {
    if (moveFrom == null) return;
    setBusy(true);
    try {
      const payload = await api<ProgramPayload>("/api/programs/move", {
        method: "POST",
        body: JSON.stringify({ profileId, fromDay: moveFrom, toDay, weekNumber: week }),
      });
      setData(payload);
      setMoveFrom(null);
      setInfo(`Moved to ${DAY_LABELS[toDay]}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not move that day.");
    } finally {
      setBusy(false);
    }
  }

  const program = data?.program;

  if (!data) {
    return (
      <section>
        <h1>Program</h1>
        <Banner kind={error ? "bad" : undefined}>{error || "Opening your program…"}</Banner>
      </section>
    );
  }

  if (!program) {
    return (
      <section className="stack">
        <h1>Program</h1>
        <p>No 6-week block yet.</p>
        <button className="btn primary" type="button" onClick={onBuild}>
          Build a Program
        </button>
      </section>
    );
  }

  const usedDays = new Set(program.days.map((day) => day.dayOfWeek));

  return (
    <section className="stack">
      <div>
        <h1>Week {program.viewingWeek} of 6</h1>
        <p className="muted">{program.title}</p>
      </div>
      <div className="bar" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={index < program.viewingWeek ? "on" : ""} />
        ))}
      </div>
      <div className="week-row">
        {Array.from({ length: 6 }, (_, index) => index + 1).map((number) => (
          <button key={number} className={number === program.viewingWeek ? "week-pill on" : "week-pill"} type="button" onClick={() => void showWeek(number)}>
            {number}
          </button>
        ))}
      </div>
      <p className="note">{program.cue}</p>
      <Banner kind="bad">{error}</Banner>
      <Banner kind="good">{info}</Banner>
      {program.complete ? <p className="note">This block is finished. Start the next 6 weeks when you are ready.</p> : null}
      {program.days.map((day) => (
        <article key={day.dayOfWeek} className="card stack">
          <button className="day" type="button" onClick={() => setOpenDay(openDay === day.dayOfWeek ? null : day.dayOfWeek)}>
            <strong>{day.label}</strong>
            <span className="muted">
              {day.title} · {day.durationMin} min
            </span>
          </button>
          {openDay === day.dayOfWeek ? (
            <div className="stack">
              {day.plan.exercises.map((exercise) => (
                <div key={exercise.logKey} className="stack">
                  <Photo id={exercise.equipmentId} alt={exercise.name} />
                  <h3>{exercise.name}</h3>
                  <p className="muted">{exercise.muscles}</p>
                  <p>{exercise.cues}</p>
                  <div className="row-actions">
                    <button className="btn ghost small" type="button" disabled={busy} onClick={() => void adjust(day, exercise, { sets: exercise.sets - 1 })}>
                      Fewer sets
                    </button>
                    <div className="count">{exercise.sets} sets</div>
                    <button className="btn ghost small" type="button" disabled={busy} onClick={() => void adjust(day, exercise, { sets: exercise.sets + 1 })}>
                      More sets
                    </button>
                  </div>
                  <div className="row-actions">
                    <button className="btn ghost small" type="button" disabled={busy} onClick={() => void adjust(day, exercise, { restSec: exercise.restSec - 15 })}>
                      Less rest
                    </button>
                    <div className="count">{exercise.restSec}s rest</div>
                    <button className="btn ghost small" type="button" disabled={busy} onClick={() => void adjust(day, exercise, { restSec: exercise.restSec + 15 })}>
                      More rest
                    </button>
                  </div>
                  <button className="btn ghost" type="button" onClick={() => setSwap({ day: day.dayOfWeek, exercise })}>
                    Swap this move
                  </button>
                </div>
              ))}
              <button className="btn ghost" type="button" onClick={() => setMoveFrom(day.dayOfWeek)}>
                Move {day.label}
              </button>
              {program.viewingWeek === program.currentWeek ? (
                <button className="btn primary" type="button" onClick={() => onStart(day.id)}>
                  Start this workout
                </button>
              ) : null}
            </div>
          ) : null}
        </article>
      ))}
      <button className="btn primary" type="button" disabled={busy} onClick={() => void refresh()}>
        {program.complete ? "Start Next 6-Week Block" : "Refresh Program"}
      </button>
      <button className="btn ghost" type="button" onClick={onBuild}>
        Change preferences
      </button>
      {swap ? (
        <div className="sheet" role="dialog" aria-label="Swap this move">
          <div className="panel stack">
            <h2>Swap {swap.exercise.name}</h2>
            <p>This updates this week and the weeks still ahead.</p>
            {equipment
              .filter((item) => item.name !== swap.exercise.name)
              .slice(0, 5)
              .map((item) => (
                <button
                  key={item.id}
                  className="btn green"
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void applySwap({
                      name: item.name,
                      equipmentId: item.id,
                      muscles: item.muscles,
                      cues: `Use ${item.name}. Move slowly and stop with a few reps still in you.`,
                    })
                  }
                >
                  {item.name}
                </button>
              ))}
            {BODYWEIGHT.filter((item) => item.name !== swap.exercise.name).map((item) => (
              <button key={item.name} className="btn ghost" type="button" disabled={busy} onClick={() => void applySwap(item)}>
                {item.name}
              </button>
            ))}
            <button className="btn ghost" type="button" onClick={() => setSwap(null)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
      {moveFrom != null ? (
        <div className="sheet" role="dialog" aria-label="Move this day">
          <div className="panel stack">
            <h2>Move {DAY_LABELS[moveFrom]}</h2>
            {DAY_LABELS.map((label, index) =>
              usedDays.has(index) ? null : (
                <button key={label} className="btn green" type="button" disabled={busy} onClick={() => void move(index)}>
                  {label}
                </button>
              ),
            )}
            <button className="btn ghost" type="button" onClick={() => setMoveFrom(null)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
