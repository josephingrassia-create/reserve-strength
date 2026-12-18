"use client";

import { useEffect, useState } from "react";
import type { WorkoutPlan } from "@/lib/types";
import { api } from "./api";
import { Banner } from "./Photo";

type Day = {
  dayOfWeek: number;
  short: string;
  dateNumber: number;
  workout: null | {
    id: string;
    label: string;
    title: string;
    durationMin: number;
    completedAt: string | null;
    plan: WorkoutPlan;
  };
};

export function ThisWeek({
  profileId,
  week,
  onClose,
  onOpen,
}: {
  profileId: "mom" | "dad";
  week: number;
  onClose: () => void;
  onOpen: (workoutId: string, dayOfWeek: number) => void;
}) {
  const [days, setDays] = useState<Day[]>([]);
  const [range, setRange] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<{ from: number; to: number }[]>([]);
  const [redo, setRedo] = useState<{ from: number; to: number }[]>([]);
  const [moving, setMoving] = useState<number | null>(null);

  async function load() {
    const payload = await api<{ program: null | { rangeLabel: string; calendar: Day[] } }>(`/api/programs?profileId=${profileId}&week=${week}`);
    setRange(payload.program?.rangeLabel ?? "");
    setDays(payload.program?.calendar ?? []);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [profileId, week]);

  async function move(from: number, to: number, record: boolean) {
    setBusy(true);
    setError("");
    try {
      await api("/api/programs/move", { method: "POST", body: JSON.stringify({ profileId, fromDay: from, toDay: to, weekNumber: week }) });
      if (record) {
        setUndo((stack) => [...stack, { from, to }]);
        setRedo([]);
      }
      await load();
      setMoving(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not move that day.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sheet" role="dialog" aria-label="This Week">
      <div className="panel stack">
        <div className="ladder-top">
          <button className="swap-dot" type="button" onClick={onClose} aria-label="Close">✕</button>
          <div>
            <h2 style={{ margin: 0 }}>This Week</h2>
            <div style={{ color: "var(--yellow)", fontWeight: 800 }}>{range}</div>
          </div>
          <button className="swap-dot" type="button" style={{ background: "var(--yellow)", color: "#111" }} onClick={onClose} aria-label="Save">✓</button>
        </div>
        <Banner kind="bad">{error}</Banner>
        <div className="week-list">
          {days.map((day) => (
            <div key={day.dayOfWeek} className="week-row-item">
              <div>
                <div className="muted">{day.short}</div>
                <div className={day.workout?.completedAt ? "dot done" : "dot"}>{day.workout?.completedAt ? "✓" : day.dateNumber || ""}</div>
              </div>
              {day.workout ? (
                <button className="card" type="button" style={{ display: "grid", gridTemplateColumns: "64px 1fr", gap: 10, textAlign: "left" }} onClick={() => onOpen(day.workout!.id, day.dayOfWeek)}>
                  {day.workout.plan.exercises.find((item) => item.equipmentId) ? (
                    <img className="thumb" alt="" src={`/api/equipment/${day.workout.plan.exercises.find((item) => item.equipmentId)?.equipmentId}/photo`} />
                  ) : <div className="thumb" />}
                  <span>
                    <span className="muted">{day.workout.completedAt ? "Complete" : `${day.workout.durationMin} min`}</span>
                    <strong style={{ display: "block" }}>{day.workout.title.replace(/ · Week \d$/, "")}</strong>
                    <span className="muted">{day.workout.plan.exercises[0]?.muscles}</span>
                    <span className="swap-dot" style={{ display: "inline-grid", width: 36, height: 36 }} onClick={(event) => { event.stopPropagation(); setMoving(day.dayOfWeek); }}>⋮</span>
                  </span>
                </button>
              ) : (
                <div className="card" style={{ borderStyle: "dashed" }}>Rest day {moving != null ? <button className="btn small" type="button" onClick={() => void move(moving, day.dayOfWeek, true)}>+ Move here</button> : null}</div>
              )}
            </div>
          ))}
        </div>
        {moving != null ? <p className="note">Pick a rest day, or tap another workout to swap those days.</p> : null}
        {moving != null
          ? days.filter((day) => day.workout && day.dayOfWeek !== moving).map((day) => (
              <button key={day.dayOfWeek} className="btn ghost" type="button" disabled={busy} onClick={() => void move(moving, day.dayOfWeek, true)}>
                Swap with {day.short}
              </button>
            ))
          : null}
        <div className="row-actions">
          <button className="btn ghost small" type="button" disabled={busy} onClick={() => void api("/api/programs/restore", { method: "POST", body: JSON.stringify({ profileId, weekNumber: week }) }).then(() => load())}>
            Restore original
          </button>
          <button className="btn ghost small" type="button" disabled={!undo.length || busy} onClick={() => { const last = undo[undo.length - 1]; if (!last) return; setUndo((stack) => stack.slice(0, -1)); setRedo((stack) => [...stack, last]); void move(last.to, last.from, false); }}>
            Undo
          </button>
          <button className="btn ghost small" type="button" disabled={!redo.length || busy} onClick={() => { const last = redo[redo.length - 1]; if (!last) return; setRedo((stack) => stack.slice(0, -1)); setUndo((stack) => [...stack, last]); void move(last.from, last.to, false); }}>
            Redo
          </button>
        </div>
      </div>
    </div>
  );
}
