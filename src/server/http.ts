import { NextResponse } from "next/server";
import type { ProfileId } from "@/lib/types";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

export async function readJson(req: Request, max = 80_000): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > max) throw new HttpError(413, "That was too long.");
  if (!text.trim()) return {};
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new HttpError(400, "We couldn't read that.");
    }
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "We couldn't read that.");
  }
}

export function profileId(value: unknown): ProfileId | null {
  return value === "mom" || value === "dad" ? value : null;
}

export function requireProfile(value: unknown): ProfileId {
  const id = profileId(value);
  if (!id) throw new HttpError(400, "Choose Mom or Dad first.");
  return id;
}

export function safeLog(tag: string, error: unknown) {
  const msg = error instanceof Error ? error.message : "";
  if (/key|password|postgres:\/\/|database_url|bearer|vapid|private|secret/i.test(msg)) {
    console.error(tag);
    return;
  }
  console.error(tag, msg.slice(0, 180));
}

export function handleError(error: unknown) {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  safeLog("request failed", error);
  return json({ error: "Something went wrong. Please try again." }, 500);
}

export function asJson<T>(value: unknown): T {
  if (typeof value === "string") return JSON.parse(value) as T;
  return value as T;
}

export function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1 || value === "1";
}

export function asNum(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return new Date().toISOString();
}

export function clipId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9-]{8,80}$/.test(value)) {
    throw new HttpError(400, "That item was not found.");
  }
  return value;
}
