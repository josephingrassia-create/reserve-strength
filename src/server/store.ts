import { randomUUID } from "node:crypto";
import { buildBuiltinWorkout, type CatalogItem } from "@/lib/builtin";
import { sql } from "@/lib/db";
import { CATEGORIES, SAFETY_LINE, type Equipment, type Profile, type ProfileId, type Session, type SetLog, type Workout, type WorkoutPlan } from "@/lib/types";
import { DAY_LABELS, formatDateKey, greeting, laNow } from "@/lib/time";
import { tweakToday } from "@/lib/program";
import { isAllowedPushEndpoint } from "@/lib/push-endpoint";
import { clip, coercePlan, suggestWeight } from "@/lib/plan";
import { completeJson, coachInfo, VISION_SYSTEM, workoutPrompt } from "@/server/ai";
import { asBool, asIso, asJson, asNum, HttpError } from "@/server/http";
import { getVapid, sendToProfile } from "@/server/push";

type ProfileRow = {
  id: ProfileId;
  display_name: string;
  goals: string;
  limitations: string;
  reminder_enabled: unknown;
  reminder_time: string;
};

export async function takeToken(bucket: string, limit: number): Promise<boolean> {
  const hour = new Date().toISOString().slice(0, 13);
  const rows = await sql<{ count: number }>(
    `insert into rate_limits (bucket, count) values ($1, 1)
     on conflict (bucket) do update set count = rate_limits.count + 1
     returning count`,
    [`${bucket}:${hour}`],
  );
  return Number(rows[0]?.count ?? 1) <= limit;
}

export async function getBoot() {
  const now = laNow();
  const { publicKey } = await getVapid();
  const profiles = await sql<{ id: ProfileId; display_name: string }>(
    "select id, display_name from profiles order by id desc",
  );
  return {
    profiles: profiles.map((row) => ({ id: row.id, displayName: row.display_name })),
    coach: coachInfo(),
    vapidPublicKey: publicKey,
    today: {
      dayOfWeek: now.dayOfWeek,
      dateKey: now.dateKey,
      label: formatDateKey(now.dateKey),
      greeting: greeting(now.hour),
    },
  };
}

function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    goals: row.goals,
    limitations: row.limitations,
    reminderEnabled: asBool(row.reminder_enabled),
    reminderTime: row.reminder_time,
  };
}

async function profileRow(id: ProfileId): Promise<Profile> {
  const rows = await sql<ProfileRow>(
    "select id, display_name, goals, limitations, reminder_enabled, reminder_time from profiles where id = $1",
    [id],
  );
  if (!rows[0]) throw new HttpError(404, "Choose Mom or Dad first.");
  return mapProfile(rows[0]);
}

export async function updateProfile(id: ProfileId, patch: Record<string, unknown>): Promise<Profile> {
  const current = await profileRow(id);
  const goals = patch.goals === undefined ? current.goals : clip(patch.goals, 2000);
  const limitations = patch.limitations === undefined ? current.limitations : clip(patch.limitations, 2000);
  const reminderEnabled = patch.reminderEnabled === undefined ? current.reminderEnabled : patch.reminderEnabled === true;
  let reminderTime = current.reminderTime;
  if (patch.reminderTime !== undefined) {
    const time = clip(patch.reminderTime, 5);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new HttpError(400, "Choose a time like 7:30 PM.");
    reminderTime = time;
  }
  await sql(
    `update profiles set goals = $2, limitations = $3, reminder_enabled = $4, reminder_time = $5 where id = $1`,
    [id, goals, limitations, reminderEnabled, reminderTime],
  );
  return profileRow(id);
}

function mapEquipment(row: {
  id: string;
  name: string;
  category: string;
  muscles: string;
  labeled: unknown;
  has_photo: unknown;
  created_at: unknown;
}): Equipment {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    muscles: row.muscles,
    labeled: asBool(row.labeled),
    hasPhoto: asBool(row.has_photo),
    createdAt: asIso(row.created_at),
  };
}

export async function listEquipment(): Promise<Equipment[]> {
  const rows = await sql<{
    id: string;
    name: string;
    category: string;
    muscles: string;
    labeled: unknown;
    has_photo: unknown;
    created_at: unknown;
  }>(
    `select id, name, category, muscles, labeled,
            (photo_base64 is not null and photo_base64 <> '') as has_photo,
            created_at
     from equipment
     order by created_at desc`,
  );
  return rows.map(mapEquipment);
}

async function catalog(): Promise<CatalogItem[]> {
  const rows = await sql<CatalogItem>("select id, name, category, muscles from equipment order by created_at desc");
  return rows;
}

async function assertRoom() {
  const rows = await sql<{ n: number }>("select count(*)::int as n from equipment");
  if (Number(rows[0]?.n ?? 0) >= 80) {
    throw new HttpError(400, "The gym list is full. Delete a machine you don't use.");
  }
}

export async function addNamedEquipment(input: Record<string, unknown>): Promise<Equipment> {
  await assertRoom();
  const name = clip(input.name, 80);
  if (!name) throw new HttpError(400, "Type the name on the machine.");
  const category = categoryOr(input.category);
  const muscles = clip(input.muscles, 120);
  const id = randomUUID();
  await sql(
    `insert into equipment (id, name, category, muscles, labeled) values ($1, $2, $3, $4, true)`,
    [id, name, category, muscles],
  );
  const rows = await listEquipment();
  const created = rows.find((item) => item.id === id);
  if (!created) throw new HttpError(500, "Something went wrong. Please try again.");
  return created;
}

export async function addPhotoEquipment(file: { mime: string; base64: string }): Promise<Equipment> {
  await assertRoom();
  const id = randomUUID();
  let name = "Needs a name";
  let category = "Machine";
  let muscles = "";
  let labeled = false;
  const allowed = await takeToken("vision", 40);
  if (allowed && (process.env.OPENAI_API_KEY?.trim() || process.env.XAI_API_KEY?.trim())) {
    const result = await completeJson({
      system: VISION_SYSTEM,
      user: [
        { type: "text", text: "What gym machine is this?" },
        { type: "image_url", image_url: { url: `data:${file.mime};base64,${file.base64}` } },
      ],
      maxTokens: 300,
    });
    if (result && result.raw && typeof result.raw === "object") {
      const row = result.raw as Record<string, unknown>;
      const guessed = clip(row.name, 80);
      if (guessed && !/needs a name|unknown|not sure/i.test(guessed)) {
        name = guessed;
        category = categoryOr(row.category);
        muscles = clip(row.muscles, 120);
        labeled = true;
      }
    }
  }
  await sql(
    `insert into equipment (id, name, category, muscles, photo_base64, photo_mime, labeled)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, name, category, muscles, file.base64, file.mime, labeled],
  );
  const created = (await listEquipment()).find((item) => item.id === id);
  if (!created) throw new HttpError(500, "Something went wrong. Please try again.");
  return created;
}

export async function updateEquipment(id: string, input: Record<string, unknown>): Promise<Equipment> {
  const name = clip(input.name, 80);
  if (!name) throw new HttpError(400, "Type the name on the machine.");
  const rows = await sql(
    `update equipment set name = $2, category = $3, muscles = $4, labeled = true where id = $1 returning id`,
    [id, name, categoryOr(input.category), clip(input.muscles, 120)],
  );
  if (rows.length === 0) throw new HttpError(404, "That machine is no longer in the list.");
  const updated = (await listEquipment()).find((item) => item.id === id);
  if (!updated) throw new HttpError(404, "That machine is no longer in the list.");
  return updated;
}

export async function deleteEquipment(id: string) {
  await sql("delete from equipment where id = $1", [id]);
}

export async function equipmentPhoto(id: string): Promise<{ mime: string; bytes: Buffer } | null> {
  const rows = await sql<{ photo_base64: string | null; photo_mime: string | null }>(
    "select photo_base64, photo_mime from equipment where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row?.photo_base64) return null;
  const mime = row.photo_mime === "image/png" || row.photo_mime === "image/webp" ? row.photo_mime : "image/jpeg";
  return { mime, bytes: Buffer.from(row.photo_base64, "base64") };
}

function categoryOr(value: unknown): string {
  const text = clip(value, 40);
  return (CATEGORIES as readonly string[]).includes(text) ? text : "Machine";
}

async function recentWeights(profileId: ProfileId): Promise<{ name: string; weightLb: number }[]> {
  const rows = await sql<{ exercise_name: string; weight_lb: unknown }>(
    `select exercise_name, weight_lb from set_logs
     where profile_id = $1 and weight_lb is not null
     order by created_at desc
     limit 80`,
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

function mapWorkout(row: {
  id: string;
  profile_id: ProfileId;
  title: string;
  prompt: string;
  duration_min: unknown;
  plan: unknown;
  source: string;
  created_at: unknown;
}): Workout {
  const source = row.source === "openai" || row.source === "xai" ? row.source : "builtin";
  return {
    id: row.id,
    profileId: row.profile_id,
    title: row.title,
    prompt: row.prompt,
    durationMin: Number(row.duration_min) || 45,
    plan: asJson<WorkoutPlan>(row.plan),
    source,
    createdAt: asIso(row.created_at),
  };
}

export async function generateWorkout(profileId: ProfileId, promptRaw: unknown) {
  const prompt = clip(promptRaw, 500);
  if (prompt.length < 3) throw new HttpError(400, "Tell us what you want to train. A sentence is enough.");
  const profile = await profileRow(profileId);
  const equipment = await catalog();
  const history = await recentWeights(profileId);
  const now = laNow();
  const hasKey = Boolean(process.env.OPENAI_API_KEY?.trim() || process.env.XAI_API_KEY?.trim());
  const allowed = hasKey ? await takeToken("generate", 30) : false;
  let plan: WorkoutPlan | null = null;
  let source: Workout["source"] = "builtin";
  let note = "";
  if (hasKey && allowed) {
    const messages = workoutPrompt({
      prompt,
      goals: profile.goals,
      limitations: profile.limitations,
      equipment,
      history,
    });
    const ai = await completeJson({ system: messages.system, user: messages.user, maxTokens: 1800 });
    if (ai) {
      plan = coercePlan(ai.raw, { equipment, history, fallbackDuration: 45 });
      if (plan) source = ai.provider;
    }
    if (!plan) note = "The personal coach was busy, so this one uses the built-in plan.";
  } else if (hasKey && !allowed) {
    note = "The personal coach is resting after a lot of requests. This one uses the built-in plan.";
  }
  if (!plan) {
    plan = buildBuiltinWorkout({
      prompt,
      goals: profile.goals,
      limitations: profile.limitations,
      equipment,
      history,
      dateKey: now.dateKey,
    });
    source = "builtin";
  }
  plan = {
    ...plan,
    safety: SAFETY_LINE,
    exercises: plan.exercises.map((exercise) => ({
      ...exercise,
      suggestedWeightLb:
        exercise.suggestedWeightLb ??
        suggestWeight(exercise.name, history) ??
        (exercise.useLabel ? suggestWeight(exercise.useLabel, history) : null),
    })),
  };
  const id = randomUUID();
  await sql(
    `insert into workouts (id, profile_id, title, prompt, duration_min, plan, source)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [id, profileId, plan.title, prompt, plan.durationMin, JSON.stringify(plan), source],
  );
  const workout = await workoutById(profileId, id);
  return { workout, note };
}

async function workoutById(profileId: ProfileId, id: string): Promise<Workout> {
  const rows = await sql<{
    id: string;
    profile_id: ProfileId;
    title: string;
    prompt: string;
    duration_min: unknown;
    plan: unknown;
    source: string;
    created_at: unknown;
  }>("select id, profile_id, title, prompt, duration_min, plan, source, created_at from workouts where id = $1 and profile_id = $2", [
    id,
    profileId,
  ]);
  if (!rows[0]) throw new HttpError(404, "That workout is no longer saved.");
  return mapWorkout(rows[0]);
}

export async function deleteWorkout(profileId: ProfileId, id: string) {
  const rows = await sql("delete from workouts where id = $1 and profile_id = $2 returning id", [id, profileId]);
  if (rows.length === 0) throw new HttpError(404, "That workout is no longer saved.");
}

export async function getWeek(profileId: ProfileId) {
  const workouts = await sql<{
    id: string;
    profile_id: ProfileId;
    title: string;
    prompt: string;
    duration_min: unknown;
    plan: unknown;
    source: string;
    created_at: unknown;
  }>(
    `select id, profile_id, title, prompt, duration_min, plan, source, created_at
     from workouts where profile_id = $1 order by created_at desc limit 40`,
    [profileId],
  );
  const schedule = await sql<{ day_of_week: number; id: string; title: string; duration_min: unknown; plan: unknown }>(
    `select s.day_of_week, w.id, w.title, w.duration_min, w.plan
     from schedule s join workouts w on w.id = s.workout_id
     where s.profile_id = $1`,
    [profileId],
  );
  const mapped = workouts.map(mapWorkout);
  const now = laNow();
  return {
    today: now.dayOfWeek,
    days: [1, 2, 3, 4, 5, 6, 0].map((day) => {
      const slot = schedule.find((item) => Number(item.day_of_week) === day);
      const plan = slot ? asJson<WorkoutPlan>(slot.plan) : null;
      return {
        dayOfWeek: day,
        label: DAY_LABELS[day] ?? "Day",
        workout: slot && plan
          ? { id: slot.id, title: slot.title, durationMin: Number(slot.duration_min) || 45, exerciseCount: plan.exercises.length }
          : null,
      };
    }),
    saved: mapped.map((workout) => ({
      id: workout.id,
      title: workout.title,
      durationMin: workout.durationMin,
      exerciseCount: workout.plan.exercises.length,
      createdAt: workout.createdAt,
    })),
  };
}

export async function setSchedule(profileId: ProfileId, dayOfWeek: number, workoutId: string) {
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    throw new HttpError(400, "Pick a day of the week.");
  }
  await workoutById(profileId, workoutId);
  await sql(
    `insert into schedule (profile_id, day_of_week, workout_id) values ($1, $2, $3)
     on conflict (profile_id, day_of_week) do update set workout_id = excluded.workout_id`,
    [profileId, dayOfWeek, workoutId],
  );
  return getWeek(profileId);
}

export async function clearSchedule(profileId: ProfileId, dayOfWeek: number) {
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    throw new HttpError(400, "Pick a day of the week.");
  }
  await sql("delete from schedule where profile_id = $1 and day_of_week = $2", [profileId, dayOfWeek]);
  return getWeek(profileId);
}

export async function getHome(profileId: ProfileId) {
  const profile = await profileRow(profileId);
  const now = laNow();
  await sql(
    `update sessions set status = 'abandoned'
     where profile_id = $1 and status = 'active' and started_at < now() - interval '18 hours'`,
    [profileId],
  );
  const activeRows = await sql<{ id: string; title: string; started_at: unknown }>(
    `select id, title, started_at from sessions
     where profile_id = $1 and status = 'active'
     order by started_at desc limit 1`,
    [profileId],
  );
  const schedule = await sql<{ day_of_week: number; id: string; title: string; duration_min: unknown; plan: unknown }>(
    `select s.day_of_week, w.id, w.title, w.duration_min, w.plan
     from schedule s join workouts w on w.id = s.workout_id
     where s.profile_id = $1`,
    [profileId],
  );
  const slots = schedule.map((row) => ({
    day: Number(row.day_of_week),
    id: row.id,
    title: row.title,
    durationMin: Number(row.duration_min) || 45,
    plan: asJson<WorkoutPlan>(row.plan),
  }));
  const todaySlot = slots.find((slot) => slot.day === now.dayOfWeek) ?? null;
  let next: { label: string; title: string } | null = null;
  for (let step = 1; step <= 7; step += 1) {
    const day = (now.dayOfWeek + step) % 7;
    const hit = slots.find((slot) => slot.day === day);
    if (hit) {
      next = { label: DAY_LABELS[day] ?? "Next", title: hit.title };
      break;
    }
  }
  const counts = await sql<{ equipment: number; saved: number }>(
    `select
       (select count(*)::int from equipment) as equipment,
       (select count(*)::int from workouts where profile_id = $1) as saved`,
    [profileId],
  );
  return {
    profile,
    today: {
      dayOfWeek: now.dayOfWeek,
      dateKey: now.dateKey,
      label: formatDateKey(now.dateKey),
      greeting: greeting(now.hour),
    },
    scheduled: todaySlot
      ? {
          id: todaySlot.id,
          title: todaySlot.title,
          durationMin: todaySlot.durationMin,
          exerciseCount: todaySlot.plan.exercises.length,
          equipmentIds: todaySlot.plan.exercises.map((item) => item.equipmentId).filter((id): id is string => Boolean(id)).slice(0, 4),
        }
      : null,
    next,
    activeSession: activeRows[0]
      ? { id: activeRows[0].id, title: activeRows[0].title, startedAt: asIso(activeRows[0].started_at) }
      : null,
    equipmentCount: Number(counts[0]?.equipment ?? 0),
    savedCount: Number(counts[0]?.saved ?? 0),
    coach: coachInfo(),
  };
}

export async function startSession(profileId: ProfileId, workoutId: string, tweak?: string): Promise<Session> {
  const workout = await workoutById(profileId, workoutId);
  const history = await recentWeights(profileId);
  let plan: WorkoutPlan = {
    ...workout.plan,
    exercises: workout.plan.exercises.map((exercise) => ({
      ...exercise,
      suggestedWeightLb:
        suggestWeight(exercise.name, history) ??
        (exercise.useLabel ? suggestWeight(exercise.useLabel, history) : null) ??
        exercise.suggestedWeightLb,
    })),
  };
  if (tweak === "knee" || tweak === "short" || tweak === "shoulder") plan = tweakToday(plan, tweak);
  await sql(
    `update sessions set status = 'abandoned'
     where profile_id = $1 and status = 'active'`,
    [profileId],
  );
  const id = randomUUID();
  await sql(
    `insert into sessions (id, profile_id, workout_id, title, plan, status)
     values ($1, $2, $3, $4, $5::jsonb, 'active')`,
    [id, profileId, workout.id, plan.title, JSON.stringify(plan)],
  );
  return getSession(profileId, id);
}

export async function getSession(profileId: ProfileId, id: string): Promise<Session> {
  const rows = await sql<{
    id: string;
    profile_id: ProfileId;
    workout_id: string | null;
    title: string;
    plan: unknown;
    status: string;
    started_at: unknown;
    completed_at: unknown;
  }>("select id, profile_id, workout_id, title, plan, status, started_at, completed_at from sessions where id = $1 and profile_id = $2", [
    id,
    profileId,
  ]);
  if (!rows[0]) throw new HttpError(404, "That workout is no longer open.");
  const logs = await sql<{
    log_key: string;
    exercise_name: string;
    set_number: number;
    weight_lb: unknown;
    reps: unknown;
    effort: string | null;
  }>(
    `select log_key, exercise_name, set_number, weight_lb, reps, effort
     from set_logs where session_id = $1 order by set_number asc`,
    [id],
  );
  return {
    id: rows[0].id,
    profileId: rows[0].profile_id,
    workoutId: rows[0].workout_id,
    title: rows[0].title,
    plan: asJson<WorkoutPlan>(rows[0].plan),
    status: rows[0].status === "completed" ? "completed" : "active",
    startedAt: asIso(rows[0].started_at),
    completedAt: rows[0].completed_at ? asIso(rows[0].completed_at) : null,
    logs: logs.map(mapLog),
  };
}

function mapLog(row: {
  log_key: string;
  exercise_name: string;
  set_number: number;
  weight_lb: unknown;
  reps: unknown;
  effort?: string | null;
}): SetLog {
  return {
    logKey: row.log_key,
    exerciseName: row.exercise_name,
    setNumber: Number(row.set_number),
    weightLb: asNum(row.weight_lb),
    reps: asNum(row.reps),
    effort: row.effort ?? null,
  };
}

export async function logSet(profileId: ProfileId, sessionId: string, input: Record<string, unknown>): Promise<Session> {
  const session = await getSession(profileId, sessionId);
  if (session.status !== "active") throw new HttpError(400, "This workout is already finished.");
  const logKey = clip(input.logKey, 80);
  const exercise = session.plan.exercises.find((item) => item.logKey === logKey);
  if (!exercise) throw new HttpError(400, "That exercise is not in this workout.");
  const setNumber = Number(input.setNumber);
  if (!Number.isInteger(setNumber) || setNumber < 1 || setNumber > exercise.sets) {
    throw new HttpError(400, "That set is not in this exercise.");
  }
  let weight: number | null = null;
  if (input.weightLb !== null && input.weightLb !== undefined && input.weightLb !== "") {
    weight = Number(input.weightLb);
    if (!Number.isFinite(weight) || weight < 0 || weight > 2000) throw new HttpError(400, "Enter a weight in pounds, or leave it blank.");
    weight = Math.round(weight * 10) / 10;
  }
  const reps = Number(input.reps);
  if (!Number.isInteger(reps) || reps < 1 || reps > 100) throw new HttpError(400, "How many reps did you do?");
  const effort = typeof input.effort === "string" ? clip(input.effort, 20) : null;
  await sql(
    `insert into set_logs (id, session_id, profile_id, log_key, exercise_name, set_number, weight_lb, reps, effort)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (session_id, log_key, set_number)
     do update set weight_lb = excluded.weight_lb, reps = excluded.reps, exercise_name = excluded.exercise_name, effort = excluded.effort`,
    [randomUUID(), sessionId, profileId, logKey, exercise.name, setNumber, weight, reps, effort],
  );
  return getSession(profileId, sessionId);
}

export async function completeSession(profileId: ProfileId, sessionId: string): Promise<Session> {
  const rows = await sql(
    `update sessions set status = 'completed', completed_at = coalesce(completed_at, now())
     where id = $1 and profile_id = $2 returning id`,
    [sessionId, profileId],
  );
  if (rows.length === 0) throw new HttpError(404, "That workout is no longer open.");
  return getSession(profileId, sessionId);
}

export async function getHistory(profileId: ProfileId) {
  await profileRow(profileId);
  const sessions = await sql<{
    id: string;
    title: string;
    started_at: unknown;
    completed_at: unknown;
  }>(
    `select id, title, started_at, completed_at from sessions
     where profile_id = $1 and status = 'completed'
     order by coalesce(completed_at, started_at) desc
     limit 30`,
    [profileId],
  );
  const ids = sessions.map((session) => session.id);
  const logs =
    ids.length === 0
      ? []
      : await sql<{
          session_id: string;
          exercise_name: string;
          set_number: number;
          weight_lb: unknown;
          reps: unknown;
          created_at: unknown;
        }>(
          `select session_id, exercise_name, set_number, weight_lb, reps, created_at
           from set_logs where profile_id = $1 and session_id = any($2::text[])
           order by created_at asc`,
          [profileId, ids],
        );
  const recent = await sql<{
    session_id: string;
    exercise_name: string;
    weight_lb: unknown;
    reps: unknown;
    created_at: unknown;
  }>(
    `select session_id, exercise_name, weight_lb, reps, created_at
     from set_logs
     where profile_id = $1 and weight_lb is not null
     order by created_at asc
     limit 500`,
    [profileId],
  );
  const bySession = new Map<string, Map<string, { setNumber: number; weightLb: number | null; reps: number | null }[]>>();
  for (const row of logs) {
    const group = bySession.get(row.session_id) ?? new Map();
    const sets = group.get(row.exercise_name) ?? [];
    sets.push({ setNumber: Number(row.set_number), weightLb: asNum(row.weight_lb), reps: asNum(row.reps) });
    group.set(row.exercise_name, sets);
    bySession.set(row.session_id, group);
  }
  const progress = new Map<string, { at: string; weight: number; reps: number | null }[]>();
  const bestInSession = new Map<string, { at: string; weight: number; reps: number | null }>();
  for (const row of recent) {
    const weight = asNum(row.weight_lb);
    if (weight == null) continue;
    const key = `${row.exercise_name}::${row.session_id}`;
    const prev = bestInSession.get(key);
    if (!prev || weight >= prev.weight) {
      bestInSession.set(key, { at: asIso(row.created_at), weight, reps: asNum(row.reps) });
    }
  }
  for (const [key, value] of bestInSession) {
    const name = key.split("::")[0] ?? key;
    const list = progress.get(name) ?? [];
    list.push(value);
    progress.set(name, list);
  }
  const lastWeights = [...progress.entries()]
    .map(([name, list]) => {
      const ordered = list.sort((a, b) => a.at.localeCompare(b.at));
      const last = ordered[ordered.length - 1];
      const previous = ordered.length > 1 ? ordered[ordered.length - 2] : null;
      return {
        name,
        weightLb: last?.weight ?? 0,
        reps: last?.reps ?? null,
        date: last?.at ?? "",
        previousWeightLb: previous?.weight ?? null,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 40);
  return {
    sessions: sessions.map((session) => {
      const group =
        bySession.get(session.id) ??
        new Map<string, { setNumber: number; weightLb: number | null; reps: number | null }[]>();
      return {
        id: session.id,
        title: session.title,
        startedAt: asIso(session.started_at),
        completedAt: session.completed_at ? asIso(session.completed_at) : null,
        exercises: [...group.entries()].map(([name, sets]) => ({
          name,
          sets: sets.sort((a, b) => a.setNumber - b.setNumber),
        })),
      };
    }),
    lastWeights,
  };
}

export async function saveSubscription(
  profileId: ProfileId,
  subscription: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } },
) {
  const endpoint = typeof subscription.endpoint === "string" ? subscription.endpoint.trim() : "";
  const p256dh = clip(subscription.keys?.p256dh, 200);
  const auth = clip(subscription.keys?.auth, 200);
  if (!isAllowedPushEndpoint(endpoint) || !p256dh || !auth) {
    throw new HttpError(400, "This phone did not share a notification address we can use.");
  }
  await sql(
    `insert into push_subscriptions (id, profile_id, endpoint, p256dh, auth)
     values ($1, $2, $3, $4, $5)
     on conflict (profile_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`,
    [randomUUID(), profileId, endpoint, p256dh, auth],
  );
}

export async function sendTest(profileId: ProfileId) {
  const allowed = await takeToken(`test:${profileId}`, 8);
  if (!allowed) throw new HttpError(429, "That's enough test reminders for this hour. Try again later.");
  const profile = await profileRow(profileId);
  const result = await sendToProfile(profileId, {
    title: "Reserve Strength test",
    body: `This is a test for ${profile.displayName}. Tomorrow's note will remind you to pack your gym bag, shoes, and clothes.`,
  });
  if (result.subscriptions === 0) {
    throw new HttpError(400, "Turn on notifications first, and choose Allow when the phone asks.");
  }
  if (result.sent === 0) {
    throw new HttpError(502, "The phone did not accept the reminder. Check that notifications are allowed, then try again.");
  }
  return { sent: result.sent };
}
