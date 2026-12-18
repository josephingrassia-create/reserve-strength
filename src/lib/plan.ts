import { SAFETY_LINE, type WorkoutExercise, type WorkoutPlan, type WorkoutStep } from "./types";

export function clip(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function parseModelJson(text: string): unknown {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fence ? fence[1] : trimmed;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no json");
  return JSON.parse(body.slice(start, end + 1)) as unknown;
}

export function parseMinutes(prompt: string): number {
  const text = prompt.toLowerCase();
  if (/half\s+an\s+hour/.test(text)) return 30;
  const labeled = text.match(/(\d{1,3})\s*(?:-|\s)?\s*(?:min|minute)/);
  if (labeled) return clamp(Number(labeled[1]), 15, 90);
  if (/\ban hour\b|\b60 minutes\b/.test(text)) return 60;
  return 45;
}

export function targetReps(reps: string): number {
  const nums = reps.match(/\d+/g)?.map(Number).filter((n) => n > 0 && n < 40) ?? [];
  if (nums.length === 0) return 10;
  if (nums.length === 1) return nums[0];
  return Math.round((nums[0] + nums[nums.length - 1]) / 2);
}

export function suggestWeight(
  name: string,
  history: { name: string; weightLb: number }[],
): number | null {
  const key = norm(name);
  if (!key) return null;
  const hit = history.find((item) => {
    const other = norm(item.name);
    return other === key || other.includes(key) || key.includes(other);
  });
  if (!hit || !Number.isFinite(hit.weightLb) || hit.weightLb <= 0) return null;
  return Math.round(hit.weightLb * 10) / 10;
}

type Eq = { id: string; name: string; muscles: string };

export function coercePlan(
  raw: unknown,
  ctx: { equipment: Eq[]; history: { name: string; weightLb: number }[]; fallbackDuration: number },
): WorkoutPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const exercisesIn = Array.isArray(obj.exercises) ? obj.exercises : [];
  const equipmentById = new Map(ctx.equipment.map((item) => [item.id, item]));
  const exercises: WorkoutExercise[] = [];
  for (const item of exercisesIn.slice(0, 8)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const equipment = typeof row.equipmentId === "string" ? equipmentById.get(row.equipmentId) : undefined;
    const name = clip(row.name, 80) || equipment?.name || "";
    if (!name) continue;
    const sets = clamp(Number(row.sets ?? 3), 1, 5);
    const reps = clip(row.reps, 20) || "8-12";
    const restSec = clamp(Number(row.restSec ?? 90), 30, 180);
    exercises.push({
      logKey: slug(name, exercises.length),
      name,
      useLabel: equipment && norm(equipment.name) !== norm(name) ? equipment.name : null,
      equipmentId: equipment?.id ?? null,
      muscles: clip(row.muscles, 80) || equipment?.muscles || "",
      sets,
      reps,
      suggestedReps: targetReps(reps),
      restSec,
      cues: clip(row.cues, 400) || "Move slowly. Stop with a few reps still in you.",
      suggestedWeightLb: suggestWeight(name, ctx.history) ?? suggestWeight(equipment?.name ?? "", ctx.history),
    });
  }
  if (exercises.length < 3) return null;
  const durationMin = clamp(Number(obj.durationMin ?? ctx.fallbackDuration), 15, 90);
  return {
    title: clip(obj.title, 80) || "Strength workout",
    summary: clip(obj.summary, 220) || "A steady strength session with rest between sets.",
    durationMin,
    safety: SAFETY_LINE,
    warmup: steps(obj.warmup, ctx.equipment),
    exercises,
    cooldown: steps(obj.cooldown, ctx.equipment),
  };
}

function steps(value: unknown, equipment: Eq[]): WorkoutStep[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map(equipment.map((item) => [item.id, item]));
  const out: WorkoutStep[] = [];
  for (const item of value.slice(0, 5)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const name = clip(row.name, 80);
    const detail = clip(row.detail, 240);
    if (!name || !detail) continue;
    const equipmentId = typeof row.equipmentId === "string" && byId.has(row.equipmentId) ? row.equipmentId : null;
    out.push({ name, detail, equipmentId });
  }
  return out;
}

export function slug(name: string, index: number): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "move";
  return `${base}-${index}`;
}

export function norm(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function flagsFromText(text: string): { knee: boolean; shoulder: boolean; back: boolean; easy: boolean } {
  const value = text.toLowerCase();
  const pace = value.replace(/\b(easy|gentle|light) on\b[^.]*/g, "");
  return {
    knee: /knee|knees/.test(value),
    shoulder: /shoulder|rotator|overhead/.test(value),
    back: /low back|lower back|back pain|sore back|lumbar/.test(value),
    easy: /\beasy\b|\bgentle\b|\blight\b|beginner|go easy/.test(pace),
  };
}

export function focusFromText(text: string): "lower" | "upper" | "push" | "pull" | "core" | "full" {
  const value = text.toLowerCase();
  const lower = /lower|leg|glute|squat|lunge/.test(value);
  const upper = /upper|chest|shoulder|arm|back/.test(value);
  if (/full body|total body|whole body/.test(value) || (lower && upper)) return "full";
  if (lower && !upper) return "lower";
  if (/push/.test(value) && !/pull/.test(value)) return "push";
  if (/pull/.test(value) && !/push/.test(value)) return "pull";
  if (/core|abs|belly/.test(value)) return "core";
  if (upper && !lower) return "upper";
  return "full";
}
