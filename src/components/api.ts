import type { CoachInfo, Equipment, Profile, Session, Workout, WorkoutPlan } from "@/lib/types";

export type BootData = {
  profiles: { id: Profile["id"]; displayName: string }[];
  coach: CoachInfo;
  vapidPublicKey: string;
  today: { dayOfWeek: number; dateKey: string; label: string; greeting: string };
};

export type HomeData = {
  profile: Profile;
  today: BootData["today"];
  scheduled: null | {
    id: string;
    title: string;
    durationMin: number;
    exerciseCount: number;
    equipmentIds: string[];
  };
  next: null | { label: string; title: string };
  activeSession: null | { id: string; title: string; startedAt: string };
  equipmentCount: number;
  savedCount: number;
  coach: CoachInfo;
  program: null | {
    id: string;
    title: string;
    startDate: string;
    currentWeek: number;
    complete: boolean;
    cue: string;
    todayWorkout: null | { id: string; title: string; durationMin: number; exerciseCount: number; equipmentIds: string[] };
    todayOnly: boolean;
    todayNote: string;
    next: null | { label: string; title: string };
    days: number[];
  };
};

export type WeekData = {
  today: number;
  days: { dayOfWeek: number; label: string; workout: null | { id: string; title: string; durationMin: number; exerciseCount: number } }[];
  saved: { id: string; title: string; durationMin: number; exerciseCount: number; createdAt: string }[];
};

export type HistoryData = {
  sessions: {
    id: string;
    title: string;
    startedAt: string;
    completedAt: string | null;
    exercises: { name: string; sets: { setNumber: number; weightLb: number | null; reps: number | null }[] }[];
  }[];
  lastWeights: { name: string; weightLb: number; reps: number | null; date: string; previousWeightLb: number | null }[];
};

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(path, { ...init, headers, cache: "no-store" });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong. Please try again.");
  }
  return data as T;
}

export function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const max = 1400;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("This photo could not be read. Try a JPEG."));
        return;
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("This photo could not be read. Try a JPEG."))),
        "image/jpeg",
        0.82,
      );
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This photo could not be read. Try a JPEG or PNG."));
    };
    image.src = url;
  });
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export type { Equipment, Session, Workout, WorkoutPlan, Profile };
