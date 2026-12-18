"use client";

import { useEffect, useState } from "react";
import { formatTimeLabel } from "@/lib/time";
import type { CoachInfo, Profile } from "@/lib/types";
import { api, urlBase64ToUint8Array } from "./api";
import { Banner } from "./Photo";

export function Settings({
  profileId,
  vapidPublicKey,
  coach,
  onBack,
}: {
  profileId: "mom" | "dad";
  vapidPublicKey: string;
  coach: CoachInfo;
  onBack: () => void;
}) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [goals, setGoals] = useState("");
  const [limitations, setLimitations] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    api<{ profile: Profile }>(`/api/home?profileId=${profileId}`)
      .then((data) => {
        const home = data as unknown as { profile: Profile };
        setProfile(home.profile);
        setGoals(home.profile.goals);
        setLimitations(home.profile.limitations);
      })
      .catch((err: Error) => setError(err.message));
  }, [profileId]);

  async function saveNotes() {
    setBusy("Saving notes…");
    setError("");
    try {
      const data = await api<{ profile: Profile }>(`/api/profiles/${profileId}`, {
        method: "PATCH",
        body: JSON.stringify({ goals, limitations }),
      });
      setProfile(data.profile);
      setInfo("Notes saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy("");
    }
  }

  async function saveTime(reminderTime: string) {
    setError("");
    try {
      const data = await api<{ profile: Profile }>(`/api/profiles/${profileId}`, {
        method: "PATCH",
        body: JSON.stringify({ reminderTime }),
      });
      setProfile(data.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the time.");
    }
  }

  async function toggleReminder() {
    if (!profile) return;
    setError("");
    setInfo("");
    if (profile.reminderEnabled) {
      setBusy("Turning off…");
      try {
        const data = await api<{ profile: Profile }>(`/api/profiles/${profileId}`, {
          method: "PATCH",
          body: JSON.stringify({ reminderEnabled: false }),
        });
        setProfile(data.profile);
        setInfo("Night-before reminders are off.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not turn reminders off.");
      } finally {
        setBusy("");
      }
      return;
    }
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setError("This browser cannot show reminders. Chrome on Android can.");
      return;
    }
    setBusy("Asking the phone…");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError("Notifications are blocked. In Chrome, allow notifications for this site, then try again.");
        setBusy("");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
      });
      await api("/api/push/subscribe", {
        method: "POST",
        body: JSON.stringify({ profileId, subscription: subscription.toJSON() }),
      });
      const data = await api<{ profile: Profile }>(`/api/profiles/${profileId}`, {
        method: "PATCH",
        body: JSON.stringify({ reminderEnabled: true }),
      });
      setProfile(data.profile);
      setInfo("Reminders are on. The night before a workout, your phone will nudge you to pack your bag.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not turn reminders on.");
    } finally {
      setBusy("");
    }
  }

  async function testPush() {
    setBusy("Sending a test…");
    setError("");
    setInfo("");
    try {
      await api("/api/push/test", { method: "POST", body: JSON.stringify({ profileId }) });
      setInfo("Test sent. Check your notifications.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The test did not send.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="stack">
      <button className="btn ghost" type="button" onClick={onBack}>
        Back
      </button>
      <div>
        <h1>Settings</h1>
        <p className="muted">These notes shape every workout for {profileId === "dad" ? "Dad" : "Mom"}.</p>
      </div>
      <Banner kind="bad">{error}</Banner>
      <Banner kind="good">{info}</Banner>
      <label className="field">
        Goals
        <textarea value={goals} onChange={(event) => setGoals(event.target.value)} placeholder="Stay strong for hiking and grandkids" />
      </label>
      <label className="field">
        Anything to go easy on
        <textarea value={limitations} onChange={(event) => setLimitations(event.target.value)} placeholder="Right knee, no deep bends" />
      </label>
      <button className="btn primary" type="button" disabled={Boolean(busy)} onClick={() => void saveNotes()}>
        Save notes
      </button>
      <div className="card stack">
        <h2>Night-before reminder</h2>
        <p>The evening before a planned workout, we remind you to pack your gym bag and clothes. Time is Pacific, for Alamo.</p>
        <label className="field">
          Evening reminder time
          <input
            type="time"
            value={profile?.reminderTime ?? "19:30"}
            onChange={(event) => {
              const reminderTime = event.target.value;
              setProfile((current) => (current ? { ...current, reminderTime } : current));
              void saveTime(reminderTime);
            }}
          />
        </label>
        <p className="muted">{formatTimeLabel(profile?.reminderTime ?? "19:30")} Pacific</p>
        <button className={profile?.reminderEnabled ? "btn green" : "btn ghost"} type="button" disabled={Boolean(busy) || !profile} onClick={() => void toggleReminder()}>
          {busy || !profile ? busy || "Loading…" : profile.reminderEnabled ? "Reminders are on" : "Turn on reminders"}
        </button>
        <button className="btn ghost" type="button" disabled={Boolean(busy)} onClick={() => void testPush()}>
          Send test notification
        </button>
      </div>
      <p className="muted">Coach: {coach.mode === "personal" ? "Personal" : "Built-in"}</p>
    </section>
  );
}
