import { randomUUID } from "node:crypto";
import type { CatalogItem } from "@/lib/builtin";
import { sql } from "@/lib/db";
import {
  BLOCK_WEEKS,
  adjustExercise,
  assembleProgram,
  buildBuiltinProgram,
  currentBlockWeek,
  parseQuestionnaire,
  replaceExercise,
  tweakToday,
  type BuiltDay,
  type Questionnaire,
  type SwapChoice,
} from "@/lib/program";
import { coercePlan } from "@/lib/plan";
import { DAY_LABELS, laNow } from "@/lib/time";
import { SAFETY_LINE, type ProfileId, type WorkoutPlan } from "@/lib/types";
import { completeJson } from "@/server/ai";
import { asJson, asNum, HttpError } from "@/server/http";

type ProgramRow = {
  id: string;
  profile_id: ProfileId;
  title: string;
  status: string;
  start_date: string;
  source: string;
  questionnaire: unknown;
  weeks: unknown;
};

type WeekSlot = { weekNumber: number; cue: string; days: { dayOfWeek: number; workoutId: string }[] };

export async function reminderTarget(profileId: string, dayOfWeek: number, dateKey: string): Promise<{ title: string }[]> {
  const program = await activeRow(profileId as ProfileId);
  if (!program) return [];
  const position = currentBlockWeek(program.start_date, dateKey);
  if (position.complete) return [];
  const weeks = asJson<WeekSlot[]>(program.weeks);
  const week = weeks.find((item) => item.weekNumber === position.week) ?? weeks[0];
  const day = week?.days.find((item) => item.dayOfWeek === dayOfWeek);
  if (!day) return [];
  const rows = await sql<{ title: string }>("select title from workouts where id = $1 and profile_id = $2", [
    day.workoutId,
    profileId,
  ]);
  return rows[0] ? [{ title: rows[0].title }] : [];
}

export async function programHome(profileId: ProfileId) {
  const now = laNow();
  const program = await activeRow(profileId);
  if (!program) return { program: null };
  const position = currentBlockWeek(program.start_date, now.dateKey);
  const weeks = asJson<WeekSlot[]>(program.weeks);
  const week = weeks.find((item) => item.weekNumber === position.week) ?? weeks[0];
  const todaySlot = week?.days.find((item) => item.dayOfWeek === now.dayOfWeek) ?? null;
  const override = await sql<{ workout_id: string; note: string }>(
    "select workout_id, note from day_overrides where profile_id = $1 and date_key = $2",
    [profileId, now.dateKey],
  );
  const workoutId = override[0]?.workout_id ?? todaySlot?.workoutId ?? null;
  const workout = workoutId ? await workoutBrief(profileId, workoutId) : null;
  let next: { label: string; title: string } | null = null;
  if (week) {
    for (let step = 1; step <= 7; step += 1) {
      const day = (now.dayOfWeek + step) % 7;
      const hit = week.days.find((item) => item.dayOfWeek === day);
      if (!hit) continue;
      const brief = await workoutBrief(profileId, hit.workoutId);
      if (brief) next = { label: DAY_LABELS[day] ?? "Next", title: brief.title };
      break;
    }
  }
  return {
    program: {
      id: program.id,
      title: program.title,
      startDate: program.start_date,
      currentWeek: position.week,
      complete: position.complete,
      cue: week?.cue ?? "",
      todayWorkout: workout,
      todayOnly: Boolean(override[0]),
      todayNote: override[0]?.note ?? "",
      next: position.complete ? null : next,
      days: (week?.days ?? []).map((day) => day.dayOfWeek),
    },
  };
}

export async function programWeek(profileId: ProfileId, weekNumber: number) {
  const program = await activeRow(profileId);
  if (!program) return { program: null };
  const now = laNow();
  const position = currentBlockWeek(program.start_date, now.dateKey);
  const weeks = asJson<WeekSlot[]>(program.weeks);
  const week = weeks.find((item) => item.weekNumber === clampWeek(weekNumber)) ?? weeks[0];
  const days = [];
  for (const day of week?.days ?? []) {
    const full = await workoutFull(profileId, day.workoutId);
    if (full) days.push({ dayOfWeek: day.dayOfWeek, label: DAY_LABELS[day.dayOfWeek] ?? "Day", ...full });
  }
  return {
    program: {
      id: program.id,
      title: program.title,
      startDate: program.start_date,
      currentWeek: position.week,
      complete: position.complete,
      viewingWeek: week?.weekNumber ?? 1,
      cue: week?.cue ?? "",
      questionnaire: asJson<Questionnaire>(program.questionnaire),
      days,
    },
  };
}

export async function createProgram(profileId: ProfileId, raw: unknown) {
  const questionnaire = parseQuestionnaire(raw);
  if (!questionnaire) throw new HttpError(400, "Answer each step of the program questions.");
  await saveLimitations(profileId, questionnaire.limitations);
  return saveBuiltProgram(profileId, questionnaire);
}

export async function refreshProgram(profileId: ProfileId) {
  const current = await activeRow(profileId);
  if (!current) throw new HttpError(400, "Build a program first.");
  const questionnaire = parseQuestionnaire(asJson(current.questionnaire));
  if (!questionnaire) throw new HttpError(400, "Build a program first.");
  return saveBuiltProgram(profileId, questionnaire);
}

export async function tweakProgramDay(profileId: ProfileId, kind: unknown) {
  if (kind !== "knee" && kind !== "short" && kind !== "shoulder") {
    throw new HttpError(400, "Pick a change for today.");
  }
  const now = laNow();
  const home = await programHome(profileId);
  const currentId = home.program?.todayWorkout?.id;
  if (!currentId || !home.program || home.program.complete) {
    throw new HttpError(400, "There is no workout to change today.");
  }
  const sourceId = home.program.todayOnly ? await templateWorkoutId(profileId, now) : currentId;
  const source = await workoutFull(profileId, sourceId ?? currentId);
  if (!source) throw new HttpError(404, "That workout is no longer saved.");
  const plan = tweakToday(source.plan, kind);
  const id = randomUUID();
  await insertWorkout(profileId, id, plan, "builtin");
  const note =
    kind === "knee" ? "Easier on the knees today." : kind === "short" ? "Shorter session today." : "Gentler on the shoulders today.";
  await sql(
    `insert into day_overrides (profile_id, date_key, workout_id, note) values ($1, $2, $3, $4)
     on conflict (profile_id, date_key) do update set workout_id = excluded.workout_id, note = excluded.note`,
    [profileId, now.dateKey, id, note],
  );
  return programHome(profileId);
}

export async function swapProgramExercise(profileId: ProfileId, body: Record<string, unknown>) {
  const choice: SwapChoice = {
    name: typeof body.name === "string" ? body.name.trim().slice(0, 80) : "",
    equipmentId: typeof body.equipmentId === "string" ? body.equipmentId : null,
    muscles: typeof body.muscles === "string" ? body.muscles.slice(0, 80) : "",
    cues: typeof body.cues === "string" ? body.cues.slice(0, 400) : "Move slowly. Stop with a few reps still in you.",
  };
  if (!choice.name) throw new HttpError(400, "Pick a replacement move.");
  if (choice.equipmentId) {
    const rows = await sql("select id from equipment where id = $1", [choice.equipmentId]);
    if (rows.length === 0) choice.equipmentId = null;
  }
  await editSlot(profileId, body, (plan) => replaceExercise(plan, String(body.logKey ?? ""), choice));
  return programWeek(profileId, Number(body.weekNumber));
}

export async function adjustProgramExercise(profileId: ProfileId, body: Record<string, unknown>) {
  await editSlot(profileId, body, (plan) =>
    adjustExercise(plan, String(body.logKey ?? ""), {
      sets: numberOrUndefined(body.sets),
      restSec: numberOrUndefined(body.restSec),
      reps: typeof body.reps === "string" ? body.reps : undefined,
    }),
  );
  return programWeek(profileId, Number(body.weekNumber));
}

export async function moveProgramDay(profileId: ProfileId, body: Record<string, unknown>) {
  const fromDay = Number(body.fromDay);
  const toDay = Number(body.toDay);
  if (!Number.isInteger(fromDay) || !Number.isInteger(toDay) || fromDay < 0 || toDay > 6 || fromDay > 6 || toDay < 0) {
    throw new HttpError(400, "Pick a day of the week.");
  }
  const program = await activeRow(profileId);
  if (!program) throw new HttpError(404, "Build a program first.");
  const weeks = asJson<WeekSlot[]>(program.weeks);
  if (weeks.some((week) => week.days.some((day) => day.dayOfWeek === toDay))) {
    throw new HttpError(400, "That day already has a workout. Pick an open day.");
  }
  const next = weeks.map((week) => ({
    ...week,
    days: week.days.map((day) => (day.dayOfWeek === fromDay ? { ...day, dayOfWeek: toDay } : day)),
  }));
  await sql("update programs set weeks = $2::jsonb where id = $1 and profile_id = $3", [
    program.id,
    JSON.stringify(next),
    profileId,
  ]);
  return programWeek(profileId, Number(body.weekNumber) || 1);
}

async function editSlot(profileId: ProfileId, body: Record<string, unknown>, change: (plan: WorkoutPlan) => WorkoutPlan) {
  const program = await activeRow(profileId);
  if (!program) throw new HttpError(404, "Build a program first.");
  const weekNumber = clampWeek(Number(body.weekNumber));
  const dayOfWeek = Number(body.dayOfWeek);
  const scope = body.scope === "once" ? "once" : "forward";
  const weeks = asJson<WeekSlot[]>(program.weeks);
  const targets = weeks.filter((week) => (scope === "once" ? week.weekNumber === weekNumber : week.weekNumber >= weekNumber));
  let changed = 0;
  for (const week of targets) {
    const day = week.days.find((item) => item.dayOfWeek === dayOfWeek);
    if (!day) continue;
    const full = await workoutFull(profileId, day.workoutId);
    if (!full) continue;
    await sql("update workouts set plan = $2::jsonb, title = $3, duration_min = $4 where id = $1 and profile_id = $5", [
      day.workoutId,
      JSON.stringify(change(full.plan)),
      change(full.plan).title,
      change(full.plan).durationMin,
      profileId,
    ]);
    changed += 1;
  }
  if (changed === 0) throw new HttpError(404, "That workout is no longer in the program.");
}

async function saveBuiltProgram(profileId: ProfileId, questionnaire: Questionnaire) {
  const allowed = await takeProgramToken();
  const equipment = await sql<CatalogItem>("select id, name, category, muscles from equipment order by created_at desc");
  const history = await recentWeights(profileId);
  const now = laNow();
  const who = profileId === "dad" ? "Dad" : "Mom";
  let source: "openai" | "xai" | "builtin" = "builtin";
  let built = buildBuiltinProgram({ questionnaire, equipment, history, dateKey: now.dateKey, who });
  if (allowed && (process.env.OPENAI_API_KEY?.trim() || process.env.XAI_API_KEY?.trim())) {
    const ai = await aiWeek(questionnaire, equipment, history);
    if (ai) {
      built = assembleProgram(ai.days, ai.title || built.title, ai.summary || built.summary);
      source = ai.provider;
    }
  }
  await sql("update programs set status = 'completed' where profile_id = $1 and status = 'active'", [profileId]);
  const weeks: WeekSlot[] = [];
  for (const week of built.weeks) {
    const days: WeekSlot["days"] = [];
    for (const day of week.days) {
      const id = randomUUID();
      await insertWorkout(profileId, id, day.plan, source);
      days.push({ dayOfWeek: day.dayOfWeek, workoutId: id });
    }
    weeks.push({ weekNumber: week.weekNumber, cue: week.cue, days });
  }
  const id = randomUUID();
  await sql(
    `insert into programs (id, profile_id, title, status, start_date, source, questionnaire, weeks)
     values ($1, $2, $3, 'active', $4, $5, $6::jsonb, $7::jsonb)`,
    [id, profileId, built.title, now.dateKey, source, JSON.stringify(questionnaire), JSON.stringify(weeks)],
  );
  await sql("delete from day_overrides where profile_id = $1", [profileId]);
  return programWeek(profileId, 1);
}

async function aiWeek(
  questionnaire: Questionnaire,
  equipment: CatalogItem[],
  history: { name: string; weightLb: number }[],
): Promise<{ title: string; summary: string; days: BuiltDay[]; provider: "openai" | "xai" } | null> {
  const machines =
    equipment.length === 0
      ? "No machines photographed yet. Use bodyweight and dumbbells."
      : equipment
          .slice(0, 40)
          .map((item) => `- id ${item.id}: ${item.name} (${item.category}; ${item.muscles || "muscles not listed"})`)
          .join("\n");
  const result = await completeJson({
    system: [
      "You write the week-1 template of a 6-week strength program for adults in their late 50s and 60s at Vim + Vigor Reserve in Alamo, California.",
      "Reply with one JSON object. No jumping, burpees, or max lifts.",
      "Use only equipment ids from the list. Use null for bodyweight.",
      "Each chosen weekday gets one workout with 2 warmup steps, 4 to 6 exercises, and 2 cooldown steps.",
      'Schema: {"title":string,"summary":string,"days":[{"dayOfWeek":number,"title":string,"summary":string,"durationMin":number,"warmup":[{"name":string,"detail":string,"equipmentId":string|null}],"exercises":[{"name":string,"equipmentId":string|null,"muscles":string,"sets":number,"reps":string,"restSec":number,"cues":string}],"cooldown":[{"name":string,"detail":string,"equipmentId":string|null}]}]}',
    ].join(" "),
    user: [
      `Days of week (0=Sunday): ${questionnaire.days.join(", ")}`,
      `Minutes: ${questionnaire.minutes}`,
      `Goals: ${questionnaire.goals.join(", ")}`,
      `Level: ${questionnaire.level}`,
      `Go easy on: ${questionnaire.limitations || "nothing noted"}`,
      `Note: ${questionnaire.note || "none"}`,
      "Recent weights:",
      history.map((item) => `- ${item.name}: ${item.weightLb} lb`).join("\n") || "none",
      "Equipment:",
      machines,
    ].join("\n"),
    maxTokens: 2500,
  });
  if (!result || !result.raw || typeof result.raw !== "object") return null;
  const row = result.raw as Record<string, unknown>;
  const daysIn = Array.isArray(row.days) ? row.days : [];
  const days: BuiltDay[] = [];
  for (const item of daysIn) {
    if (!item || typeof item !== "object") continue;
    const day = item as Record<string, unknown>;
    const dayOfWeek = Number(day.dayOfWeek);
    if (!questionnaire.days.includes(dayOfWeek)) continue;
    const plan = coercePlan(day, { equipment, history, fallbackDuration: questionnaire.minutes });
    if (!plan) continue;
    days.push({ dayOfWeek, plan: { ...plan, safety: SAFETY_LINE, durationMin: questionnaire.minutes } });
  }
  if (days.length < questionnaire.days.length) return null;
  return {
    title: typeof row.title === "string" ? row.title.slice(0, 80) : "",
    summary: typeof row.summary === "string" ? row.summary.slice(0, 240) : "",
    days,
    provider: result.provider,
  };
}

async function activeRow(profileId: ProfileId): Promise<ProgramRow | null> {
  const rows = await sql<ProgramRow>(
    `select id, profile_id, title, status, start_date, source, questionnaire, weeks
     from programs where profile_id = $1 and status = 'active'
     order by created_at desc limit 1`,
    [profileId],
  );
  return rows[0] ?? null;
}

async function workoutBrief(profileId: string, workoutId: string) {
  const rows = await sql<{ id: string; title: string; duration_min: unknown; plan: unknown }>(
    "select id, title, duration_min, plan from workouts where id = $1 and profile_id = $2",
    [workoutId, profileId],
  );
  if (!rows[0]) return null;
  const plan = asJson<WorkoutPlan>(rows[0].plan);
  return {
    id: rows[0].id,
    title: rows[0].title,
    durationMin: Number(rows[0].duration_min) || plan.durationMin,
    exerciseCount: plan.exercises.length,
    equipmentIds: plan.exercises.map((item) => item.equipmentId).filter((id): id is string => Boolean(id)).slice(0, 4),
  };
}

async function workoutFull(profileId: string, workoutId: string) {
  const rows = await sql<{ id: string; title: string; duration_min: unknown; plan: unknown }>(
    "select id, title, duration_min, plan from workouts where id = $1 and profile_id = $2",
    [workoutId, profileId],
  );
  if (!rows[0]) return null;
  const plan = asJson<WorkoutPlan>(rows[0].plan);
  return { id: rows[0].id, title: rows[0].title, durationMin: Number(rows[0].duration_min) || plan.durationMin, plan };
}

async function templateWorkoutId(profileId: ProfileId, now: { dayOfWeek: number; dateKey: string }) {
  const program = await activeRow(profileId);
  if (!program) return null;
  const position = currentBlockWeek(program.start_date, now.dateKey);
  const weeks = asJson<WeekSlot[]>(program.weeks);
  const week = weeks.find((item) => item.weekNumber === position.week);
  return week?.days.find((item) => item.dayOfWeek === now.dayOfWeek)?.workoutId ?? null;
}

async function insertWorkout(profileId: ProfileId, id: string, plan: WorkoutPlan, source: string) {
  await sql(
    `insert into workouts (id, profile_id, title, prompt, duration_min, plan, source)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [id, profileId, plan.title.slice(0, 120), "6-week program", plan.durationMin, JSON.stringify(plan), source],
  );
}

async function recentWeights(profileId: ProfileId) {
  const rows = await sql<{ exercise_name: string; weight_lb: unknown }>(
    `select exercise_name, weight_lb from set_logs
     where profile_id = $1 and weight_lb is not null
     order by created_at desc limit 80`,
    [profileId],
  );
  const seen = new Set<string>();
  const out: { name: string; weightLb: number }[] = [];
  for (const row of rows) {
    const key = row.exercise_name.toLowerCase();
    if (seen.has(key)) continue;
    const weight = asNum(row.weight_lb);
    if (weight == null) continue;
    seen.add(key);
    out.push({ name: row.exercise_name, weightLb: weight });
  }
  return out;
}

async function saveLimitations(profileId: ProfileId, limitations: string) {
  if (!limitations) return;
  await sql("update profiles set limitations = $2 where id = $1", [profileId, limitations]);
}

async function takeProgramToken(): Promise<boolean> {
  const hour = new Date().toISOString().slice(0, 13);
  const rows = await sql<{ count: number }>(
    `insert into rate_limits (bucket, count) values ($1, 1)
     on conflict (bucket) do update set count = rate_limits.count + 1
     returning count`,
    [`program:${hour}`],
  );
  return Number(rows[0]?.count ?? 1) <= 12;
}

function clampWeek(value: number): number {
  if (!Number.isInteger(value)) return 1;
  return Math.min(BLOCK_WEEKS, Math.max(1, value));
}

function numberOrUndefined(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}
