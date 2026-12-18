"use client";

import { useEffect, useState } from "react";
import { laNow } from "@/lib/time";
import type { WorkoutPlan } from "@/lib/types";
import { api } from "./api";
import { Banner } from "./Photo";

export type CalendarDay = {
  dayOfWeek: number;
  short: string;
  dateKey: string;
  dateNumber: number;
  workout: null | {
    id: string;
    dayOfWeek: number;
    label: string;
    title: string;
    durationMin: number;
    completedAt: string | null;
    plan: WorkoutPlan;
  };
};

type Payload = {
  program: null | {
    title: string;
    currentWeek: number;
    viewingWeek: number;
    complete: boolean;
    streak: number;
    cue: string;
    calendar: CalendarDay[];
  };
};

export function PlanHome({
  profileId,
  name,
  week,
  onWeek,
  onOpen,
  onBuild,
  onProgram,
  onJournal,
  onEquipment,
  onProfile,
}: {
  profileId: "mom" | "dad";
  name: string;
  week: number;
  onWeek: (week: number) => void;
  onOpen: (day: CalendarDay) => void;
  onBuild: () => void;
  onProgram: () => void;
  onJournal: () => void;
  onEquipment: () => void;
  onProfile: () => void;
}) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(0);
  const [menu, setMenu] = useState(false);
  const [weeksOpen, setWeeksOpen] = useState(false);

  useEffect(() => {
    api<Payload>(`/api/programs?profileId=${profileId}&week=${week}`)
      .then((payload) => {
        setData(payload);
        const days = payload.program?.calendar ?? [];
        const today = laNow().dayOfWeek;
        const index = days.findIndex((day) => day.dayOfWeek === today);
        setSelected(index < 0 ? 0 : index);
      })
      .catch((err: Error) => setError(err.message));
  }, [profileId, week]);

  const program = data?.program;
  const days = program?.calendar ?? [];
  const day = days[selected];

  function shift(delta: number) {
    if (!days.length) return;
    setSelected((index) => (index + delta + days.length) % days.length);
  }

  if (!data) return <Banner>{error || "Opening your plan…"}</Banner>;

  return (
    <section className="stack">
      <div className="ladder-top">
        <button className="plan-title" type="button" onClick={() => setWeeksOpen((open) => !open)}>
          Your Plan ▾
        </button>
        <button className="streak" type="button" onClick={onProfile}>
          {program?.streak ?? 0} ⚡ <span className="avatar">{name.slice(0, 1)}</span>
        </button>
      </div>
      {weeksOpen ? (
        <div className="week-row">
          {[1, 2, 3, 4, 5, 6].map((number) => (
            <button key={number} className={number === week ? "week-pill on" : "week-pill"} type="button" onClick={() => { onWeek(number); setWeeksOpen(false); }}>
              {number}
            </button>
          ))}
        </div>
      ) : null}
      <div className="pills">
        <button type="button">Your Plan</button>
        <button type="button" onClick={program ? onProgram : onBuild}>Program</button>
        <button type="button" onClick={onJournal}>Journal</button>
        <button type="button" onClick={onEquipment}>Equipment</button>
      </div>
      <Banner kind="bad">{error}</Banner>
      {!program ? (
        <div className="card stack">
          <h2>Build a 6-week program</h2>
          <p>Answer a few questions and we will lay out Week 1 of 6 through Week 6 of 6.</p>
          <button className="btn primary" type="button" onClick={onBuild}>Build a Program</button>
        </div>
      ) : (
        <>
          <p className="muted">Week {program.viewingWeek} of 6{program.complete ? " · block complete" : ""}</p>
          <div className="strip">
            {days.map((item, index) => (
              <button key={item.dayOfWeek} type="button" className={index === selected ? "selected" : ""} onClick={() => setSelected(index)}>
                <span>{item.short}</span>
                {item.workout?.completedAt ? <span className="check">✓</span> : <strong>{item.dateNumber || "·"}</strong>}
              </button>
            ))}
          </div>
          {day?.workout ? (
            <div style={{ display: "grid", gridTemplateColumns: "36px 1fr 36px", gap: 6, alignItems: "center" }}>
              <button className="swap-dot" type="button" aria-label="Previous day" onClick={() => shift(-1)}>‹</button>
              <button className="hero" type="button" onClick={() => onOpen(day)}>
                {day.workout.plan.exercises.find((item) => item.equipmentId)?.equipmentId ? (
                  <img alt="" src={`/api/equipment/${day.workout.plan.exercises.find((item) => item.equipmentId)?.equipmentId}/photo`} />
                ) : null}
                <span className="scrim" />
                <span className="badge" style={{ position: "absolute", top: 16, left: 16 }}>Week {program.viewingWeek} • {day.workout.label}</span>
                <span className="copy">
                  <h2>{day.workout.title.replace(/ · Week \d$/, "")}</h2>
                  <span>{day.workout.durationMin} min • {day.workout.plan.exercises[0]?.muscles || "Full body"}</span>
                  {day.workout.completedAt ? <div>Done</div> : null}
                </span>
              </button>
              <button className="swap-dot" type="button" aria-label="Next day" onClick={() => shift(1)}>›</button>
            </div>
          ) : (
            <div className="card stack">
              <h2>Rest day</h2>
              <p>Nothing is planned for {day?.short}. You can still train.</p>
              <button className="btn primary" type="button" onClick={() => { const next = days.find((item) => item.workout && !item.workout.completedAt); if (next) onOpen(next); }}>
                Do another workout anyway
              </button>
            </div>
          )}
          {menu ? null : null}
        </>
      )}
    </section>
  );
}
