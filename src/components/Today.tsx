"use client";

import { useEffect, useState } from "react";
import { api, type HomeData } from "./api";
import { Banner } from "./Photo";

export function Today({
  profileId,
  onGenerate,
  onGym,
  onStart,
  onContinue,
}: {
  profileId: "mom" | "dad";
  onGenerate: () => void;
  onGym: () => void;
  onStart: (workoutId: string) => void;
  onContinue: (sessionId: string) => void;
}) {
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [hideInstall, setHideInstall] = useState(true);
  const [standalone, setStandalone] = useState(true);

  useEffect(() => {
    setHideInstall(localStorage.getItem("rs-hide-install") === "1");
    setStandalone(window.matchMedia("(display-mode: standalone)").matches);
    api<HomeData>(`/api/home?profileId=${profileId}`)
      .then(setHome)
      .catch((err: Error) => setError(err.message));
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

  if (!home) {
    return (
      <section>
        <h1>Today</h1>
        <Banner kind={error ? "bad" : undefined}>{error || "Opening your plan…"}</Banner>
      </section>
    );
  }

  const fresh = home.savedCount === 0 && !home.scheduled && home.equipmentCount === 0;

  return (
    <section className="stack">
      <div>
        <h1>
          {home.today.greeting}
        </h1>
        <p className="muted">{home.today.label}</p>
      </div>
      <Banner kind="bad">{error}</Banner>
      {home.profile.limitations ? <p className="note">Going easy on: {home.profile.limitations}</p> : null}
      {!standalone && !hideInstall ? (
        <div className="card">
          <h2>Put this on your home screen</h2>
          <p>In Chrome, open the menu and tap Install app or Add to Home screen. It will open like a normal app.</p>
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
      {home.scheduled ? (
        <div className="card stack">
          <p className="muted">Today at Vim + Vigor Reserve</p>
          <h2>{home.scheduled.title}</h2>
          <p>
            {home.scheduled.durationMin} minutes · {home.scheduled.exerciseCount} exercises
          </p>
          {home.scheduled.equipmentIds.length > 0 ? (
            <div className="thumbs">
              {home.scheduled.equipmentIds.map((id) => (
                <img key={id} alt="" src={`/api/equipment/${id}/photo`} />
              ))}
            </div>
          ) : null}
          <button className="btn primary" type="button" disabled={busy} onClick={() => start(home.scheduled!.id)}>
            {busy ? "Starting…" : "Start workout"}
          </button>
        </div>
      ) : (
        <div className="card stack">
          <h2>Rest day</h2>
          <p>{home.next ? `Next up is ${home.next.label}: ${home.next.title}.` : "Nothing is on the calendar yet."}</p>
        </div>
      )}
      {fresh ? (
        <div className="card">
          <h2>Start here</h2>
          <ol className="steps">
            <li>Add photos of the machines you like. You can skip this.</li>
            <li>Describe the workout you want, in a sentence.</li>
            <li>Follow it one exercise at a time. Log the weight and reps.</li>
          </ol>
        </div>
      ) : null}
      <button className="btn green" type="button" onClick={onGenerate}>
        Make a workout
      </button>
      <button className="btn ghost" type="button" onClick={onGym}>
        Gym machines
      </button>
    </section>
  );
}
