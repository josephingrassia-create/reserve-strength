"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { est1rm } from "@/lib/program";
import type { Session, WorkoutExercise } from "@/lib/types";
import { api } from "./api";
import { Banner, Photo } from "./Photo";

const EFFORTS = ["Easy", "Medium", "Hard"];

export function Player({
  profileId,
  sessionId,
  onExit,
}: {
  profileId: "mom" | "dad";
  sessionId: string;
  onExit: () => void;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [index, setIndex] = useState(0);
  const [focus, setFocus] = useState(false);
  const [journal, setJournal] = useState(false);
  const [rest, setRest] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false);
  const [menu, setMenu] = useState(false);
  const dinged = useRef(false);
  const started = useRef(Date.now());

  useEffect(() => {
    api<{ session: Session }>(`/api/sessions/${sessionId}?profileId=${profileId}`)
      .then((data) => {
        setSession(data.session);
        started.current = new Date(data.session.startedAt).getTime();
        const first = data.session.plan.exercises.findIndex((exercise) => nextOpen(exercise, data.session) != null);
        setIndex(first < 0 ? 0 : first);
      })
      .catch((err: Error) => setError(err.message));
  }, [profileId, sessionId]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const remaining = rest == null ? 0 : Math.max(0, rest - now);
  useEffect(() => {
    if (rest == null) {
      dinged.current = false;
      return;
    }
    if (remaining === 0 && !dinged.current) {
      dinged.current = true;
      if (!muted) beep();
      navigator.vibrate?.([180, 80, 180]);
    }
  }, [remaining, rest, muted]);

  const exercise = session?.plan.exercises[index] ?? null;
  const setNumber = exercise && session ? nextOpen(exercise, session) : null;
  const totals = useMemo(() => {
    if (!session) return { done: 0, all: 1 };
    const all = session.plan.exercises.reduce((sum, item) => sum + item.sets, 0);
    const done = session.logs.length;
    return { done, all: Math.max(1, all) };
  }, [session]);

  async function log(target: WorkoutExercise, number: number, weight: string, reps: string, effort: string) {
    if (!session) return;
    const repsNumber = Number(reps);
    if (!Number.isInteger(repsNumber) || repsNumber < 1) {
      setError("How many reps did you do?");
      return;
    }
    const weightLb = weight.trim() === "" ? null : Number(weight);
    if (weightLb != null && (!Number.isFinite(weightLb) || weightLb < 0)) {
      setError("Enter a weight in pounds, or leave it blank.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await api<{ session: Session }>(`/api/sessions/${session.id}/sets`, {
        method: "POST",
        body: JSON.stringify({ profileId, logKey: target.logKey, setNumber: number, weightLb, reps: repsNumber, effort }),
      });
      setSession(data.session);
      setFocus(false);
      if (number < target.sets) {
        setRest(Date.now() + target.restSec * 1000);
      } else if (index < data.session.plan.exercises.length - 1) {
        setIndex(index + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that set.");
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (!session) return;
    setBusy(true);
    try {
      await api(`/api/sessions/${session.id}/complete`, { method: "POST", body: JSON.stringify({ profileId }) });
      onExit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the workout.");
      setBusy(false);
    }
  }

  if (!session || !exercise) {
    return <section><h1>Workout</h1><Banner kind={error ? "bad" : undefined}>{error || "Opening the workout…"}</Banner></section>;
  }

  const elapsed = Math.max(0, Math.floor((now - started.current) / 1000));
  const percent = Math.min(100, Math.round((totals.done / totals.all) * 100));
  const photo = exercise.equipmentId;
  const suggestedWeight = exercise.suggestedWeightLb == null ? "" : String(exercise.suggestedWeightLb);

  return (
    <section className="stack" style={{ minHeight: "100dvh" }}>
      <div className="player-top">
        <strong>{clock(elapsed)} • {percent}%</strong>
        <div className="row-actions" style={{ width: "auto" }}>
          <button className="swap-dot" type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? "Unmute" : "Mute"}>{muted ? "🔇" : "🔊"}</button>
          <button className="swap-dot" type="button" onClick={() => setMenu((value) => !value)} aria-label="More">•••</button>
        </div>
      </div>
      <div className="segments" aria-hidden="true">
        {session.plan.exercises.map((item, itemIndex) => (
          <span key={item.logKey} className={itemIndex <= index ? "fill" : ""} />
        ))}
      </div>
      {menu ? (
        <button className="btn ghost" type="button" disabled={busy} onClick={() => void finish()}>End workout</button>
      ) : null}
      <Banner kind="bad">{error}</Banner>
      {rest != null ? (
        <div className="timer" role="dialog" aria-label="Rest timer">
          <div className="kicker">REST</div>
          <div className="clock">{clock(Math.ceil(remaining / 1000))}</div>
          <p>Next up: Set {Math.min(exercise.sets, (setNumber ?? exercise.sets))}</p>
          {remaining === 0 ? (
            <button className="btn primary" type="button" onClick={() => setRest(null)}>Start next set</button>
          ) : (
            <>
              <button className="btn primary" type="button" onClick={() => setRest(null)}>Skip rest</button>
              <button className="btn ghost" type="button" onClick={() => setRest((value) => (value ?? Date.now()) + 15000)}>Add 15 seconds</button>
            </>
          )}
        </div>
      ) : focus && setNumber != null ? (
        <div className="stack">
          <Photo id={photo} alt={exercise.name} />
          <p className="sets-yellow">Set {setNumber} of {exercise.sets}</p>
          <h1>{exercise.suggestedReps}x {exercise.name}</h1>
          <button className="btn ghost" type="button" onClick={() => setRest(Date.now() + 15000)}>Add prep time</button>
          <button className="btn primary" type="button" disabled={busy} onClick={() => void log(exercise, setNumber, suggestedWeight, String(exercise.suggestedReps), "Medium")}>
            {exercise.name} • {setNumber} of {exercise.sets}
          </button>
        </div>
      ) : (
        <div className="stack">
          <div className="hero" style={{ minHeight: 280 }}>
            {photo ? <img alt="" src={`/api/equipment/${photo}/photo`} /> : null}
            <span className="scrim" />
            <span className="copy">
              <h2>{exercise.name}</h2>
              <span>{exercise.muscles}</span>
            </span>
          </div>
          <div className="ladder-top">
            <h2 style={{ textTransform: "uppercase" }}>{exercise.name}</h2>
            <button className="swap-dot" type="button" aria-label="Skip exercise" onClick={() => setIndex((value) => Math.min(session.plan.exercises.length - 1, value + 1))}>⏭</button>
          </div>
          <div className="band">
            <strong>{exercise.sets}x {exercise.name}</strong>
            <div>{exercise.suggestedWeightLb ? `Last time ${exercise.suggestedWeightLb} lb × ${exercise.suggestedReps}` : exercise.reps}</div>
          </div>
          {setNumber != null ? (
            <button className="btn primary" type="button" onClick={() => setFocus(true)}>Start set {setNumber}</button>
          ) : (
            <button className="btn primary" type="button" onClick={() => setIndex((value) => Math.min(session.plan.exercises.length - 1, value + 1))}>Next exercise</button>
          )}
          {index === session.plan.exercises.length - 1 && setNumber == null ? (
            <button className="btn green" type="button" disabled={busy} onClick={() => void finish()}>Finish and save</button>
          ) : null}
        </div>
      )}
      <div className="journal">
        <button className="btn ghost small" type="button" onClick={() => setJournal(true)}>Journal</button>
        <button className="btn primary small" type="button" onClick={() => setJournal(true)}>Track results</button>
      </div>
      {journal ? (
        <Journal
          session={session}
          exercise={exercise}
          busy={busy}
          onClose={() => setJournal(false)}
          onLog={(number, weight, reps, effort) => void log(exercise, number, weight, reps, effort)}
          onJump={(next) => { setIndex(next); setJournal(false); }}
        />
      ) : null}
    </section>
  );
}

function Journal({
  session,
  exercise,
  busy,
  onClose,
  onLog,
  onJump,
}: {
  session: Session;
  exercise: WorkoutExercise;
  busy: boolean;
  onClose: () => void;
  onLog: (setNumber: number, weight: string, reps: string, effort: string) => void;
  onJump: (index: number) => void;
}) {
  const logged = session.logs.filter((item) => item.logKey === exercise.logKey);
  const best = logged.reduce((max, item) => Math.max(max, item.weightLb ?? 0), exercise.suggestedWeightLb ?? 0);
  const bestReps = logged.find((item) => item.weightLb === best)?.reps ?? exercise.suggestedReps;
  const open = nextOpen(exercise, session) ?? exercise.sets;
  return (
    <div className="sheet" role="dialog" aria-label="Journal">
      <div className="panel stack">
        <div className="ex-row">
          <Photo id={exercise.equipmentId} alt={exercise.name} />
          <div>
            <h2 style={{ margin: 0 }}>{exercise.name}</h2>
            <div>Max weight: <span className="sets-yellow">{best || "—"} lb</span></div>
            <div>Est. 1 rep max: <span className="sets-yellow">{best ? est1rm(best, bestReps) : "—"} lb</span></div>
          </div>
        </div>
        {Array.from({ length: exercise.sets }, (_, offset) => offset + 1).map((number) => {
          const row = logged.find((item) => item.setNumber === number);
          return (
            <SetRow key={number} number={number} active={number === open} done={Boolean(row)} weight={row?.weightLb ?? exercise.suggestedWeightLb} reps={row?.reps ?? exercise.suggestedReps} effort={row?.effort ?? "Medium"} busy={busy} onLog={onLog} />
          );
        })}
        <div className="ladder-top">
          <span>{Math.round((logged.length / exercise.sets) * 100)}% journal</span>
          <button className="swap-dot" type="button" style={{ background: "var(--yellow)", color: "#111" }} onClick={onClose} aria-label="Close journal">✕</button>
        </div>
        <div className="pills">
          {session.plan.exercises.map((item, itemIndex) => (
            <button key={item.logKey} type="button" onClick={() => onJump(itemIndex)}>{itemIndex + 1}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SetRow({
  number,
  active,
  done,
  weight,
  reps,
  effort,
  busy,
  onLog,
}: {
  number: number;
  active: boolean;
  done: boolean;
  weight: number | null;
  reps: number;
  effort: string;
  busy: boolean;
  onLog: (setNumber: number, weight: string, reps: string, effort: string) => void;
}) {
  const [weightText, setWeightText] = useState(weight == null ? "" : String(weight));
  const [repsText, setRepsText] = useState(String(reps));
  const [effortText, setEffortText] = useState(effort || "Medium");
  return (
    <div className={active ? "band sheet-log" : "sheet-log"}>
      <button className={done ? "num on" : "num"} type="button" disabled={busy} onClick={() => onLog(number, weightText, repsText, effortText)}>{number}</button>
      <button className="pill" type="button" onClick={() => setEffortText(EFFORTS[(EFFORTS.indexOf(effortText) + 1) % EFFORTS.length])}>{effortText}</button>
      <input aria-label={`Reps set ${number}`} inputMode="numeric" value={repsText} onChange={(event) => setRepsText(event.target.value)} />
      <input aria-label={`Weight set ${number}`} inputMode="decimal" value={weightText} onChange={(event) => setWeightText(event.target.value)} />
    </div>
  );
}

function nextOpen(exercise: WorkoutExercise, session: Session): number | null {
  for (let number = 1; number <= exercise.sets; number += 1) {
    if (!session.logs.some((item) => item.logKey === exercise.logKey && item.setNumber === number)) return number;
  }
  return null;
}

function clock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function beep() {
  try {
    const context = new AudioContext();
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.value = 660;
    osc.connect(gain);
    gain.connect(context.destination);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.35);
    osc.start();
    osc.stop(context.currentTime + 0.4);
  } catch {
    /* sound is optional */
  }
}
