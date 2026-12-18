"use client";

import { useEffect, useState } from "react";
import type { CoachInfo, ProfileId } from "@/lib/types";
import { api, type BootData } from "./api";
import { Gym } from "./Gym";
import { HistoryView } from "./HistoryView";
import { Barbell } from "./icons";
import { PlanHome, type CalendarDay } from "./PlanHome";
import { Player } from "./Player";
import { Banner } from "./Photo";
import { ProgramBuilder } from "./ProgramBuilder";
import { ProgramView } from "./ProgramView";
import { Settings } from "./Settings";
import { ThisWeek } from "./ThisWeek";
import { WorkoutDetail } from "./WorkoutDetail";

type View = "plan" | "detail" | "player" | "gym" | "history" | "settings" | "build" | "program";

export function App() {
  const [phase, setPhase] = useState<"boot" | "pick" | "app">("boot");
  const [error, setError] = useState("");
  const [profileId, setProfileId] = useState<ProfileId | null>(null);
  const [view, setView] = useState<View>("plan");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [coach, setCoach] = useState<CoachInfo>({ mode: "builtin", provider: null });
  const [vapid, setVapid] = useState("");
  const [week, setWeek] = useState(1);
  const [weekOpen, setWeekOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [workoutId, setWorkoutId] = useState<string | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    api<BootData>("/api/boot")
      .then((data) => {
        setCoach(data.coach);
        setVapid(data.vapidPublicKey);
        const saved = sessionStorage.getItem("rs-profile");
        if (saved === "mom" || saved === "dad") {
          setProfileId(saved);
          setPhase("app");
        } else setPhase("pick");
      })
      .catch((err: Error) => setError(err.message || "Could not open Reserve Strength."));
  }, []);

  function choose(id: ProfileId) {
    sessionStorage.setItem("rs-profile", id);
    setProfileId(id);
    setView("plan");
    setPhase("app");
  }

  function switchPerson() {
    const next = profileId === "mom" ? "dad" : "mom";
    sessionStorage.setItem("rs-profile", next);
    setProfileId(next);
    setProfileOpen(false);
    setView("plan");
  }

  async function start(id: string, tweak?: "knee" | "short" | "shoulder") {
    if (!profileId) return;
    const data = await api<{ session: { id: string } }>("/api/sessions", {
      method: "POST",
      body: JSON.stringify({ profileId, workoutId: id, tweak }),
    });
    setSessionId(data.session.id);
    setView("player");
  }

  function openDay(day: CalendarDay) {
    if (!day.workout) return;
    setWorkoutId(day.workout.id);
    setView("detail");
  }

  if (phase === "boot") {
    return (
      <main className="splash">
        <div>
          <div className="mark" style={{ margin: "0 auto 16px" }}><Barbell size={36} /></div>
          <h1>Reserve Strength</h1>
          <Banner kind={error ? "bad" : undefined}>{error || "Opening…"}</Banner>
        </div>
      </main>
    );
  }

  if (phase === "pick" || !profileId) {
    return (
      <main className="picker">
        <div className="mark"><Barbell size={36} /></div>
        <p className="eyebrow">Vim + Vigor Reserve · Alamo</p>
        <h1>Who is training today?</h1>
        <p>Mom and Dad each keep their own plan, weights, and reminders.</p>
        <button className="person" type="button" onClick={() => choose("mom")}><strong>Mom</strong>Your goals, notes, and workout history</button>
        <button className="person" type="button" onClick={() => choose("dad")}><strong>Dad</strong>A separate plan on this same phone</button>
      </main>
    );
  }

  const name = profileId === "dad" ? "Dad" : "Mom";
  const showNav = view === "plan" || view === "gym" || view === "history" || view === "settings";

  return (
    <div className="app">
      <main className={showNav ? "main" : "main solo"}>
        {view === "plan" ? (
          <PlanHome
            profileId={profileId}
            name={name}
            week={week}
            onWeek={setWeek}
            onOpen={openDay}
            onBuild={() => setView("build")}
            onProgram={() => setView("program")}
            onJournal={() => setView("history")}
            onEquipment={() => setView("gym")}
            onProfile={() => setProfileOpen(true)}
          />
        ) : null}
        {view === "detail" && workoutId ? (
          <WorkoutDetail
            profileId={profileId}
            week={week}
            workoutId={workoutId}
            onClose={() => setView("plan")}
            onStart={(id, tweak) => void start(id, tweak)}
            onSchedule={() => setWeekOpen(true)}
          />
        ) : null}
        {view === "program" ? (
          <ProgramView profileId={profileId} onBuild={() => setView("build")} onStart={(id) => void start(id)} />
        ) : null}
        {view === "gym" ? <Gym profileId={profileId} /> : null}
        {view === "history" ? <HistoryView profileId={profileId} /> : null}
        {view === "settings" ? <Settings profileId={profileId} vapidPublicKey={vapid} coach={coach} onBack={() => setView("plan")} /> : null}
        {view === "build" ? <ProgramBuilder profileId={profileId} onBack={() => setView("plan")} onBuilt={() => setView("plan")} /> : null}
        {view === "player" && sessionId ? <Player profileId={profileId} sessionId={sessionId} onExit={() => setView("plan")} /> : null}
      </main>
      {showNav ? (
        <nav className="nav" aria-label="Sections">
          <button type="button" aria-current={view === "plan" ? "page" : undefined} onClick={() => setView("plan")}>Workout</button>
          <button type="button" onClick={() => setWeekOpen(true)}>This Week</button>
          <button type="button" aria-current={view === "gym" ? "page" : undefined} onClick={() => setView("gym")}>Equipment</button>
          <button type="button" aria-current={view === "settings" ? "page" : undefined} onClick={() => setView("settings")}>Reminders</button>
          <button className="avatar" type="button" aria-label="Build a Program" onClick={() => setView("build")}>+</button>
        </nav>
      ) : null}
      {weekOpen ? (
        <ThisWeek
          profileId={profileId}
          week={week}
          onClose={() => setWeekOpen(false)}
          onOpen={(id) => {
            setWorkoutId(id);
            setWeekOpen(false);
            setView("detail");
          }}
        />
      ) : null}
      {profileOpen ? (
        <div className="sheet" role="dialog" aria-label="Profile">
          <div className="panel stack">
            <h2>{name}</h2>
            <button className="btn primary" type="button" onClick={switchPerson}>Switch to {profileId === "mom" ? "Dad" : "Mom"}</button>
            <button className="btn ghost" type="button" onClick={() => { setProfileOpen(false); setView("settings"); }}>Profile and reminders</button>
            <button className="btn ghost" type="button" onClick={() => setProfileOpen(false)}>Close</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
