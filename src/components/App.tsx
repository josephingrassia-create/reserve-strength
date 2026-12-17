"use client";

import { useEffect, useState } from "react";
import type { CoachInfo, ProfileId } from "@/lib/types";
import { api, type BootData } from "./api";
import { Generate } from "./Generate";
import { Gym } from "./Gym";
import { HistoryView } from "./HistoryView";
import { Barbell, IconGym, IconHistory, IconToday, IconWeek } from "./icons";
import { Player } from "./Player";
import { Banner } from "./Photo";
import { Settings } from "./Settings";
import { Today } from "./Today";
import { Week } from "./Week";

type View = "today" | "week" | "gym" | "history" | "generate" | "player" | "settings";

export function App() {
  const [phase, setPhase] = useState<"boot" | "pick" | "app">("boot");
  const [error, setError] = useState("");
  const [profileId, setProfileId] = useState<ProfileId | null>(null);
  const [view, setView] = useState<View>("today");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [coach, setCoach] = useState<CoachInfo>({ mode: "builtin", provider: null });
  const [vapid, setVapid] = useState("");
  const [todayDay, setTodayDay] = useState(0);
  const [assignDay, setAssignDay] = useState<number | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    api<BootData>("/api/boot")
      .then((data) => {
        setCoach(data.coach);
        setVapid(data.vapidPublicKey);
        setTodayDay(data.today.dayOfWeek);
        const saved = sessionStorage.getItem("rs-profile");
        if (saved === "mom" || saved === "dad") {
          setProfileId(saved);
          setPhase("app");
        } else {
          setPhase("pick");
        }
      })
      .catch((err: Error) => setError(err.message || "Could not open Reserve Strength."));
  }, []);

  function choose(id: ProfileId) {
    sessionStorage.setItem("rs-profile", id);
    setProfileId(id);
    setView("today");
    setPhase("app");
  }

  function switchPerson() {
    sessionStorage.removeItem("rs-profile");
    setProfileId(null);
    setSessionId(null);
    setView("today");
    setPhase("pick");
  }

  if (phase === "boot") {
    return (
      <main className="splash">
        <div>
          <div className="mark" style={{ margin: "0 auto 16px" }}>
            <Barbell size={36} />
          </div>
          <h1>Reserve Strength</h1>
          <Banner kind={error ? "bad" : undefined}>{error || "Opening…"}</Banner>
          {error ? (
            <button className="btn primary" type="button" onClick={() => window.location.reload()}>
              Try again
            </button>
          ) : null}
        </div>
      </main>
    );
  }

  if (phase === "pick" || !profileId) {
    return (
      <main className="picker">
        <div className="mark">
          <Barbell size={36} />
        </div>
        <p className="eyebrow">Vim + Vigor Reserve · Alamo</p>
        <h1>Who is training today?</h1>
        <p>Mom and Dad each keep their own plan, weights, and reminders.</p>
        <button className="person" type="button" onClick={() => choose("mom")}>
          <strong>Mom</strong>
          Your goals, notes, and workout history
        </button>
        <button className="person" type="button" onClick={() => choose("dad")}>
          <strong>Dad</strong>
          A separate plan on this same phone
        </button>
      </main>
    );
  }

  const showNav = view === "today" || view === "week" || view === "gym" || view === "history";
  const name = profileId === "dad" ? "Dad" : "Mom";

  return (
    <div className="app">
      {view !== "player" ? (
        <header className="header">
          <p className="eyebrow">Vim + Vigor Reserve</p>
          <h2 className="who">{name}</h2>
          <div className="header-actions">
            <button className="btn" type="button" onClick={() => setView("settings")}>
              Settings
            </button>
            <button className="btn quiet" type="button" onClick={switchPerson}>
              Switch
            </button>
          </div>
        </header>
      ) : null}
      <main className={showNav ? "main" : "main solo"}>
        {view === "today" ? (
          <Today
            profileId={profileId}
            onGenerate={() => {
              setAssignDay(null);
              setView("generate");
            }}
            onGym={() => setView("gym")}
            onStart={(id) => {
              setSessionId(id);
              setView("player");
            }}
            onContinue={(id) => {
              setSessionId(id);
              setView("player");
            }}
          />
        ) : null}
        {view === "week" ? (
          <Week
            profileId={profileId}
            onGenerateFor={(day) => {
              setAssignDay(day);
              setView("generate");
            }}
          />
        ) : null}
        {view === "gym" ? <Gym profileId={profileId} /> : null}
        {view === "history" ? <HistoryView profileId={profileId} /> : null}
        {view === "generate" ? (
          <Generate
            profileId={profileId}
            todayDay={todayDay}
            assignDay={assignDay}
            onBack={() => setView(assignDay == null ? "today" : "week")}
            onStarted={(id) => {
              setSessionId(id);
              setView("player");
            }}
          />
        ) : null}
        {view === "player" && sessionId ? (
          <Player profileId={profileId} sessionId={sessionId} onExit={() => setView("today")} />
        ) : null}
        {view === "settings" ? (
          <Settings profileId={profileId} vapidPublicKey={vapid} coach={coach} onBack={() => setView("today")} />
        ) : null}
      </main>
      {showNav ? (
        <nav className="nav" aria-label="Sections">
          <NavButton current={view} id="today" label="Today" icon={<IconToday />} onClick={setView} />
          <NavButton current={view} id="week" label="Week" icon={<IconWeek />} onClick={setView} />
          <NavButton current={view} id="gym" label="Gym" icon={<IconGym />} onClick={setView} />
          <NavButton current={view} id="history" label="History" icon={<IconHistory />} onClick={setView} />
        </nav>
      ) : null}
    </div>
  );
}

function NavButton({
  current,
  id,
  label,
  icon,
  onClick,
}: {
  current: View;
  id: View;
  label: string;
  icon: React.ReactNode;
  onClick: (view: View) => void;
}) {
  return (
    <button type="button" aria-current={current === id ? "page" : undefined} onClick={() => onClick(id)}>
      {icon}
      {label}
    </button>
  );
}
