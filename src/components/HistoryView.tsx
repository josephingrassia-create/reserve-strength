"use client";

import { useEffect, useState } from "react";
import { formatShortDate } from "@/lib/time";
import { api, type HistoryData } from "./api";
import { Banner } from "./Photo";

export function HistoryView({ profileId }: { profileId: "mom" | "dad" }) {
  const [data, setData] = useState<HistoryData | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api<HistoryData>(`/api/history?profileId=${profileId}`)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, [profileId]);

  return (
    <section className="stack">
      <div>
        <h1>History</h1>
        <p className="muted">Weights you have logged, newest first.</p>
      </div>
      <Banner kind="bad">{error}</Banner>
      <h2>Last weight used</h2>
      {data && data.lastWeights.length === 0 ? <p>Nothing logged yet. Finish a workout and it will show up here.</p> : null}
      {data?.lastWeights.map((item) => (
        <article key={item.name} className="card">
          <h3>{item.name}</h3>
          <p>
            <strong>{item.weightLb} lb</strong>
            {item.reps ? ` × ${item.reps}` : ""} · {formatShortDate(item.date)}
          </p>
          <p className="muted">{phrase(item.weightLb, item.previousWeightLb)}</p>
        </article>
      ))}
      <h2>Finished workouts</h2>
      {data && data.sessions.length === 0 ? <p>No finished workouts yet.</p> : null}
      {data?.sessions.map((session) => (
        <article key={session.id} className="card stack">
          <h3>{session.title}</h3>
          <p className="muted">{formatShortDate(session.completedAt || session.startedAt)}</p>
          <button className="btn ghost small" type="button" onClick={() => setOpen(open === session.id ? null : session.id)}>
            {open === session.id ? "Hide sets" : "Show sets"}
          </button>
          {open === session.id ? (
            session.exercises.length === 0 ? (
              <p>No sets logged.</p>
            ) : (
              session.exercises.map((exercise) => (
                <div key={exercise.name}>
                  <strong>{exercise.name}</strong>
                  {exercise.sets.map((set) => (
                    <div key={set.setNumber} className="muted">
                      Set {set.setNumber}: {set.weightLb == null ? "body weight" : `${set.weightLb} lb`}
                      {set.reps ? ` × ${set.reps}` : ""}
                    </div>
                  ))}
                </div>
              ))
            )
          ) : null}
        </article>
      ))}
    </section>
  );
}

function phrase(weight: number, previous: number | null) {
  if (previous == null) return "First time logged";
  if (weight > previous) return `Up from ${previous} lb`;
  if (weight < previous) return `Down from ${previous} lb`;
  return "Same as last time";
}
