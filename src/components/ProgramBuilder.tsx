"use client";

import { useEffect, useState } from "react";
import { DAY_LABELS } from "@/lib/time";
import { defaultDays, GOAL_OPTIONS, type GoalId, type LevelId } from "@/lib/program";
import { api } from "./api";
import { Banner } from "./Photo";

const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 0];

export function ProgramBuilder({
  profileId,
  onBack,
  onBuilt,
}: {
  profileId: "mom" | "dad";
  onBack: () => void;
  onBuilt: () => void;
}) {
  const [step, setStep] = useState(0);
  const [goals, setGoals] = useState<GoalId[]>(["strength"]);
  const [daysPerWeek, setDaysPerWeek] = useState<2 | 3 | 4>(3);
  const [days, setDays] = useState<number[]>(defaultDays(3));
  const [minutes, setMinutes] = useState<30 | 45 | 60>(45);
  const [level, setLevel] = useState<LevelId>("some");
  const [limitations, setLimitations] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ profile: { limitations: string } }>(`/api/home?profileId=${profileId}`)
      .then((data) => setLimitations(data.profile.limitations || ""))
      .catch(() => undefined);
  }, [profileId]);

  function toggleGoal(id: GoalId) {
    setGoals((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function chooseCount(count: 2 | 3 | 4) {
    setDaysPerWeek(count);
    setDays(defaultDays(count));
  }

  function toggleDay(day: number) {
    setDays((current) => {
      if (current.includes(day)) return current.filter((item) => item !== day);
      if (current.length >= daysPerWeek) return [...current.slice(1), day];
      return [...current, day];
    });
  }

  function toggleArea(area: string) {
    setAreas((current) => (current.includes(area) ? current.filter((item) => item !== area) : [...current, area]));
  }

  async function build() {
    const limitText = [areas.join(", "), limitations].filter(Boolean).join(". ");
    setBusy(true);
    setError("");
    try {
      await api("/api/programs", {
        method: "POST",
        body: JSON.stringify({
          profileId,
          questionnaire: { goals, daysPerWeek, days, minutes, level, limitations: limitText, note },
        }),
      });
      onBuilt();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build the program.");
      setBusy(false);
    }
  }

  const steps = [
    "What matters most?",
    "How many days a week?",
    "How long is a session?",
    "How comfortable are you in the gym?",
    "Anything to go easy on?",
    "Anything else?",
  ];

  return (
    <section className="stack">
      <button className="btn ghost" type="button" onClick={step === 0 ? onBack : () => setStep((value) => value - 1)}>
        Back
      </button>
      <p className="muted">Step {step + 1} of {steps.length}</p>
      <h1>{steps[step]}</h1>
      <Banner kind="bad">{error}</Banner>
      {step === 0 ? (
        <div className="stack">
          <p>Pick every goal that fits. You can choose more than one.</p>
          {GOAL_OPTIONS.map((goal) => (
            <button key={goal.id} className={goals.includes(goal.id) ? "btn on" : "btn ghost"} type="button" aria-pressed={goals.includes(goal.id)} onClick={() => toggleGoal(goal.id)}>
              {goal.label}
            </button>
          ))}
        </div>
      ) : null}
      {step === 1 ? (
        <div className="stack">
          {([2, 3, 4] as const).map((count) => (
            <button key={count} className={daysPerWeek === count ? "btn on" : "btn ghost"} type="button" onClick={() => chooseCount(count)}>
              {count} days a week
            </button>
          ))}
          <p>Pick {daysPerWeek} days. {days.length} selected.</p>
          {DAY_CHOICES.map((day) => (
            <button key={day} className={days.includes(day) ? "btn on" : "btn ghost"} type="button" aria-pressed={days.includes(day)} onClick={() => toggleDay(day)}>
              {DAY_LABELS[day]}
            </button>
          ))}
        </div>
      ) : null}
      {step === 2 ? (
        <div className="stack">
          {([30, 45, 60] as const).map((value) => (
            <button key={value} className={minutes === value ? "btn on" : "btn ghost"} type="button" onClick={() => setMinutes(value)}>
              {value} minutes
            </button>
          ))}
        </div>
      ) : null}
      {step === 3 ? (
        <div className="stack">
          <button className={level === "new" ? "btn on" : "btn ghost"} type="button" onClick={() => setLevel("new")}>
            New to lifting
          </button>
          <button className={level === "some" ? "btn on" : "btn ghost"} type="button" onClick={() => setLevel("some")}>
            Some experience
          </button>
          <button className={level === "comfortable" ? "btn on" : "btn ghost"} type="button" onClick={() => setLevel("comfortable")}>
            Comfortable in the gym
          </button>
        </div>
      ) : null}
      {step === 4 ? (
        <div className="stack">
          {["Knees", "Shoulders", "Low back", "Hips"].map((area) => (
            <button key={area} className={areas.includes(area) ? "btn on" : "btn ghost"} type="button" aria-pressed={areas.includes(area)} onClick={() => toggleArea(area)}>
              {area}
            </button>
          ))}
          <label className="field">
            Add a note
            <textarea value={limitations} onChange={(event) => setLimitations(event.target.value)} placeholder="Right knee, no deep bends" />
          </label>
        </div>
      ) : null}
      {step === 5 ? (
        <div className="stack">
          <label className="field">
            Optional note
            <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="I like the machines more than free weights" />
          </label>
          <button className="btn primary" type="button" disabled={busy || goals.length === 0 || days.length !== daysPerWeek} onClick={() => void build()}>
            {busy ? "Building your 6 weeks…" : "Build a Program"}
          </button>
        </div>
      ) : null}
      {step < 5 ? (
        <button
          className="btn primary"
          type="button"
          disabled={(step === 0 && goals.length === 0) || (step === 1 && days.length !== daysPerWeek)}
          onClick={() => setStep((value) => value + 1)}
        >
          Next
        </button>
      ) : null}
    </section>
  );
}
