"use client";

import { useEffect, useState } from "react";
import { api, type HomeData } from "./api";
import { Banner } from "./Photo";

export function Today({
  profileId,
  onBuild,
  onProgram,
  onStart,
  onContinue,
}: {
  profileId: "mom" | "dad";
  onBuild: () => void;
  onProgram: () => void;
  onStart: (workoutId: string) => void;
  onContinue: (sessionId: string) => void;
}) {
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [hideInstall, setHideInstall] = useState(true);
  const [standalone, setStandalone] = useState(true);

  function load() {
    return api<HomeData>(`/api/home?profileId=${profileId}`)
      .then(setHome)
      .catch((err: Error) => setError(err.message));
  }

  useEffect(() => {
    setHideInstall(localStorage.getItem("rs-hide-install") === "1");
    setStandalone(window.matchMedia("(display-mode: standalone)").matches);
    void load();
  }, [profileId]);

  async function start(workoutId: string) {
    setBusy(true);
    setError("");
    try {
      const data = await api<{ session: { id: string } }>("/api/sessions", {
        method: "POST",
        body: JSON.stringify({ profileId, workoutId }),
      });
      onStart(data.session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start.");
      setBusy(false);
    }
  }

  async function tweak(kind: "knee" | "short" | "shoulder") {
    setBusy(true);
    setError("");
    try {
      const data = await api<{ program: HomeData["program"] }>("/api/programs/tweak", {
        method: "POST",
        body: JSON.stringify({ profileId, kind }),
      });
      setHome((current) => (current ? { ...current, program: data.program } : current));
      setInfo("Today only. Your 6-week plan stays the same.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change today.");
    } finally {
      setBusy(false);
    }
  }

  async function nextBlock() {
    setBusy(true);
    setError("");
    try {
      await api("/api/programs/next", { method: "POST", body: JSON.stringify({ profileId }) });
      await load();
      setInfo("Your next 6-week block is ready.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build the next block.");
    } finally {
      setBusy(false);
    }
  }

  if (!home) {
    return (
      <section>
        <h1>Today</h1>
        <Banner kind={error ? "bad" : undefined}>{error || "Opening your program…"}</Banner>
      </section>
    );
  }

  const block = home.program;

  return (
    <section className="stack">
      <div>
        <h1>{home.today.greeting}</h1>
        <p className="muted">{home.today.label}</p>
      </div>
      <Banner kind="bad">{error}</Banner>
      <Banner kind="good">{info}</Banner>
      {home.profile.limitations ? <p className="note">Going easy on: {home.profile.limitations}</p> : null}
      {!standalone && !hideInstall ? (
        <div className="card">
          <h2>Put this on your home screen</h2>
          <p>In Chrome, open the menu and tap Install app or Add to Home screen.</p>
          <button
            className="btn ghost"
            type="button"
            onClick={() => {
              localStorage.setItem("rs-hide-install", "1");
              setHideInstall(true);
            }}
          >
            Hide this
          </button>
        </div>
      ) : null}
      {home.activeSession ? (
        <div className="card stack">
          <h2>Continue your workout</h2>
          <p>{home.activeSession.title}</p>
          <button className="btn primary" type="button" onClick={() => onContinue(home.activeSession!.id)}>
            Continue workout
          </button>
        </div>
      ) : null}
      {!block ? (
        <div className="card stack">
          <h2>Build a 6-week program</h2>
          <p>Answer a few questions. We will lay out six weeks of workouts for the days you pick.</p>
          <button className="btn primary" type="button" onClick={onBuild}>
            Build a Program
          </button>
        </div>
      ) : null}
      {block?.complete ? (
        <div className="card stack">
          <h2>Your 6 weeks are done</h2>
          <p>Time for the next block. It uses your logged weights and the same preferences, and you can change those first.</p>
          <button className="btn primary" type="button" disabled={busy} onClick={() => void nextBlock()}>
            Start Next 6-Week Block
          </button>
          <button className="btn ghost" type="button" onClick={onBuild}>
            Change preferences
          </button>
        </div>
      ) : null}
      {block && !block.complete ? (
        <div className="card stack">
          <p className="muted">
            Week {block.currentWeek} of 6 · {block.title}
          </p>
          <div className="bar" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <span key={index} className={index < block.currentWeek ? "on" : ""} />
            ))}
          </div>
          <p>{block.cue}</p>
          {block.todayWorkout ? (
            <>
              <h2>{block.todayWorkout.title}</h2>
              <p>
                {block.todayWorkout.durationMin} minutes · {block.todayWorkout.exerciseCount} exercises
              </p>
              {block.todayOnly ? <p className="note">{block.todayNote} Your 6-week plan stays the same.</p> : null}
              {block.todayWorkout.equipmentIds.length > 0 ? (
                <div className="thumbs">
                  {block.todayWorkout.equipmentIds.map((id) => (
                    <img key={id} alt="" src={`/api/equipment/${id}/photo`} />
                  ))}
                </div>
              ) : null}
              <button className="btn primary" type="button" disabled={busy} onClick={() => start(block.todayWorkout!.id)}>
                {busy ? "Starting…" : "Start workout"}
              </button>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => void tweak("knee")}>
                Knee feels tight today
              </button>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => void tweak("short")}>
                Only 30 minutes
              </button>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => void tweak("shoulder")}>
                Shoulders are cranky
              </button>
            </>
          ) : (
            <>
              <h2>Rest day</h2>
              <p>{block.next ? `Next up is ${block.next.label}: ${block.next.title}.` : "Nothing else this week."}</p>
            </>
          )}
          <button className="btn ghost" type="button" onClick={onProgram}>
            See the 6-week plan
          </button>
        </div>
      ) : null}
    </section>
  );
}
