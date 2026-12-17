"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { factForDate } from "@/lib/facts";
import { laNow } from "@/lib/time";
import type { Session, WorkoutExercise } from "@/lib/types";
import { api } from "./api";
import { Banner, Photo } from "./Photo";

type Phase =
  | { kind: "intro" }
  | { kind: "warmup"; index: number }
  | { kind: "exercise"; index: number }
  | { kind: "cooldown"; index: number }
  | { kind: "done" };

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
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "intro" });
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [rest, setRest] = useState<{ until: number; label: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [ask, setAsk] = useState<"close" | "end" | null>(null);
  const dinged = useRef(false);

  useEffect(() => {
    api<{ session: Session }>(`/api/sessions/${sessionId}?profileId=${profileId}`)
      .then((data) => {
        setSession(data.session);
        setPhase(resumePhase(data.session));
      })
      .catch((err: Error) => setError(err.message));
  }, [profileId, sessionId]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  useEffect(() => {
    if (!rest) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [rest]);

  const remaining = rest ? Math.max(0, rest.until - now) : 0;
  useEffect(() => {
    if (!rest) {
      dinged.current = false;
      return;
    }
    if (remaining === 0 && !dinged.current) {
      dinged.current = true;
      navigator.vibrate?.([180, 80, 180]);
      beep();
    }
  }, [remaining, rest]);

  const exercise = session && phase.kind === "exercise" ? session.plan.exercises[phase.index] : null;
  const currentSet = useMemo(() => (exercise && session ? nextSet(exercise, session) : null), [exercise, session]);

  useEffect(() => {
    if (!exercise || !session || currentSet == null) return;
    const previous = session.logs.find((item) => item.logKey === exercise.logKey && item.setNumber === currentSet - 1);
    const suggested = previous?.weightLb ?? exercise.suggestedWeightLb;
    setWeight(suggested == null ? "" : String(suggested));
    setReps(String(previous?.reps ?? exercise.suggestedReps));
  }, [exercise, currentSet, session]);

  async function log() {
    if (!session || !exercise || currentSet == null) return;
    const repsNumber = Number(reps);
    if (!Number.isInteger(repsNumber) || repsNumber < 1) {
      setError("How many reps did you do?");
      return;
    }
    let weightLb: number | null = null;
    if (weight.trim() !== "") {
      weightLb = Number(weight);
      if (!Number.isFinite(weightLb) || weightLb < 0) {
        setError("Enter a weight in pounds, or leave it blank.");
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      const data = await api<{ session: Session }>(`/api/sessions/${session.id}/sets`, {
        method: "POST",
        body: JSON.stringify({
          profileId,
          logKey: exercise.logKey,
          setNumber: currentSet,
          weightLb,
          reps: repsNumber,
        }),
      });
      setSession(data.session);
      if (currentSet < exercise.sets) {
        setNow(Date.now());
        setRest({ until: Date.now() + exercise.restSec * 1000, label: `Set ${currentSet + 1}` });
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
      const data = await api<{ session: Session }>(`/api/sessions/${session.id}/complete`, {
        method: "POST",
        body: JSON.stringify({ profileId }),
      });
      setSession(data.session);
      setAsk(null);
      setPhase({ kind: "done" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the workout.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <section>
        <h1>Workout</h1>
        <Banner kind={error ? "bad" : undefined}>{error || "Opening the workout…"}</Banner>
      </section>
    );
  }

  const plan = session.plan;
  const progress =
    phase.kind === "warmup"
      ? `Warm-up ${phase.index + 1} of ${plan.warmup.length}`
      : phase.kind === "exercise"
        ? `Exercise ${phase.index + 1} of ${plan.exercises.length}`
        : phase.kind === "cooldown"
          ? `Cool-down ${phase.index + 1} of ${plan.cooldown.length}`
          : phase.kind === "done"
            ? "Done"
            : "Ready";

  return (
    <section className="stack">
      <div className="row-actions">
        <button className="btn ghost" type="button" onClick={() => (phase.kind === "done" ? onExit() : setAsk("close"))}>
          Close
        </button>
        {phase.kind !== "done" ? (
          <button className="btn ghost" type="button" onClick={() => setAsk("end")}>
            End workout
          </button>
        ) : null}
      </div>
      <p className="muted">{progress}</p>
      <Banner kind="bad">{error}</Banner>
      {phase.kind === "intro" ? (
        <div className="card stack">
          <h1>{plan.title}</h1>
          <p>{plan.summary}</p>
          <p className="note">{plan.safety}</p>
          <p>One move at a time. Log each set. A rest timer starts for you.</p>
          <button
            className="btn primary"
            type="button"
            onClick={() => setPhase(plan.warmup.length ? { kind: "warmup", index: 0 } : { kind: "exercise", index: 0 })}
          >
            Begin warm-up
          </button>
        </div>
      ) : null}
      {phase.kind === "warmup" ? (
        <StepCard
          title={plan.warmup[phase.index]?.name ?? "Warm-up"}
          detail={plan.warmup[phase.index]?.detail ?? ""}
          equipmentId={plan.warmup[phase.index]?.equipmentId ?? null}
          action="Warm-up done"
          onNext={() => {
            if (phase.index + 1 < plan.warmup.length) setPhase({ kind: "warmup", index: phase.index + 1 });
            else setPhase({ kind: "exercise", index: 0 });
          }}
        />
      ) : null}
      {phase.kind === "exercise" && exercise ? (
        <div className="stack">
          <Photo id={exercise.equipmentId} alt={exercise.useLabel || exercise.name} />
          <h1>{exercise.name}</h1>
          {exercise.useLabel ? <p>Use: {exercise.useLabel}</p> : null}
          <p className="muted">{exercise.muscles}</p>
          <p className="note">{exercise.cues}</p>
          {Array.from({ length: exercise.sets }, (_, index) => index + 1).map((setNumber) => {
            const logged = session.logs.find((item) => item.logKey === exercise.logKey && item.setNumber === setNumber);
            const open = currentSet === setNumber;
            return (
              <div key={setNumber} className={logged ? "set done" : open ? "set now" : "set"}>
                <strong>Set {setNumber}</strong>
                {logged ? (
                  <p>
                    {logged.weightLb == null ? "Body weight" : `${logged.weightLb} lb`} × {logged.reps}
                  </p>
                ) : open ? (
                  <div className="stack">
                    <label className="field">
                      Weight in pounds
                      <input
                        inputMode="decimal"
                        value={weight}
                        onChange={(event) => setWeight(event.target.value)}
                        placeholder="Blank if body weight"
                      />
                    </label>
                    <label className="field">
                      Reps
                      <input
                        inputMode="numeric"
                        value={reps}
                        onChange={(event) => setReps(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") void log();
                        }}
                      />
                    </label>
                    <button className="btn primary" type="button" disabled={busy} onClick={() => void log()}>
                      {busy ? "Saving…" : `Log set ${setNumber}`}
                    </button>
                  </div>
                ) : (
                  <p className="muted">Coming up</p>
                )}
              </div>
            );
          })}
          {currentSet == null ? (
            <button
              className="btn green"
              type="button"
              onClick={() => {
                if (phase.index + 1 < plan.exercises.length) setPhase({ kind: "exercise", index: phase.index + 1 });
                else if (plan.cooldown.length) setPhase({ kind: "cooldown", index: 0 });
                else void finish();
              }}
            >
              {phase.index + 1 < plan.exercises.length ? "Next exercise" : plan.cooldown.length ? "Start cool-down" : "Finish and save"}
            </button>
          ) : null}
        </div>
      ) : null}
      {phase.kind === "cooldown" ? (
        <StepCard
          title={plan.cooldown[phase.index]?.name ?? "Cool-down"}
          detail={plan.cooldown[phase.index]?.detail ?? ""}
          equipmentId={plan.cooldown[phase.index]?.equipmentId ?? null}
          action={phase.index + 1 < plan.cooldown.length ? "Next" : "Finish and save"}
          onNext={() => {
            if (phase.index + 1 < plan.cooldown.length) setPhase({ kind: "cooldown", index: phase.index + 1 });
            else void finish();
          }}
        />
      ) : null}
      {phase.kind === "done" ? (
        <div className="card stack">
          <h1>Nice work{profileId === "dad" ? ", Dad" : ", Mom"}</h1>
          <p>{session.title} is saved in your history.</p>
          <p className="note">{factForDate(laNow().dateKey)}</p>
          <button className="btn primary" type="button" onClick={onExit}>
            Back to today
          </button>
        </div>
      ) : null}
      {rest ? (
        <div className={remaining > 0 && remaining <= 5000 ? "timer urgent" : "timer"} role="dialog" aria-label="Rest timer">
          <div className="kicker">REST</div>
          <div className="clock" aria-hidden="true">
            {clock(remaining)}
          </div>
          <p>{remaining === 0 ? "Time to lift." : `Next up: ${rest.label}`}</p>
          <div aria-live="polite" className="muted">
            {remaining === 0 ? "Rest is over. Start the next set." : ""}
          </div>
          {remaining === 0 ? (
            <button className="btn primary" type="button" onClick={() => setRest(null)}>
              Start {rest.label}
            </button>
          ) : (
            <>
              <button className="btn primary" type="button" onClick={() => setRest(null)}>
                Skip rest
              </button>
              <button
                className="btn ghost"
                type="button"
                onClick={() => setRest({ ...rest, until: Math.max(Date.now(), rest.until) + 15_000 })}
              >
                Add 15 seconds
              </button>
            </>
          )}
        </div>
      ) : null}
      {ask ? (
        <div className="sheet" role="dialog" aria-label="Leave workout">
          <div className="panel stack">
            <h2>{ask === "end" ? "Stop this workout?" : "Leave this workout?"}</h2>
            <p>The sets you logged are kept in your history.</p>
            <button className="btn primary" type="button" disabled={busy} onClick={() => void finish()}>
              Stop and save
            </button>
            <button className="btn ghost" type="button" onClick={() => setAsk(null)}>
              Keep going
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function StepCard({
  title,
  detail,
  equipmentId,
  action,
  onNext,
}: {
  title: string;
  detail: string;
  equipmentId: string | null;
  action: string;
  onNext: () => void;
}) {
  return (
    <div className="card stack">
      <Photo id={equipmentId} alt={title} />
      <h1>{title}</h1>
      <p>{detail}</p>
      <button className="btn primary" type="button" onClick={onNext}>
        {action}
      </button>
    </div>
  );
}

function resumePhase(session: Session): Phase {
  if (session.status === "completed") return { kind: "done" };
  if (session.logs.length === 0) return { kind: "intro" };
  for (let index = 0; index < session.plan.exercises.length; index += 1) {
    const exercise = session.plan.exercises[index];
    if (nextSet(exercise, session) != null) return { kind: "exercise", index };
  }
  if (session.plan.cooldown.length) return { kind: "cooldown", index: 0 };
  return { kind: "done" };
}

function nextSet(exercise: WorkoutExercise, session: Session): number | null {
  for (let setNumber = 1; setNumber <= exercise.sets; setNumber += 1) {
    if (!session.logs.some((item) => item.logKey === exercise.logKey && item.setNumber === setNumber)) return setNumber;
  }
  return null;
}

function clock(ms: number) {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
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
