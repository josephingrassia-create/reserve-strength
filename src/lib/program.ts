import { buildBuiltinWorkout, type CatalogItem } from "./builtin";
import { slug, targetReps } from "./plan";
import { DAY_LABELS } from "./time";
import { SAFETY_LINE, type WorkoutExercise, type WorkoutPlan } from "./types";

export const BLOCK_WEEKS = 6;

export const WEEK_CUES = [
  "Week 1 of 6. Learn each machine. Stop with about 3 reps still in you.",
  "Week 2 of 6. Add one rep, or a small weight bump if last week felt easy.",
  "Week 3 of 6. Keep the reps. Add a little weight if your form stayed tidy.",
  "Week 4 of 6. Hold that weight. Lower it slowly, about 3 seconds down.",
  "Week 5 of 6. Strongest week. The last reps can be hard. Keep them neat.",
  "Week 6 of 6. Easier week. Drop a little weight, or one set. This locks the gain in.",
];

export const GOAL_OPTIONS = [
  { id: "strength", label: "Strength" },
  { id: "mobility", label: "Mobility" },
  { id: "bone", label: "Bone and joint health" },
  { id: "energy", label: "Energy" },
  { id: "fatloss", label: "Fat loss" },
] as const;

export type GoalId = (typeof GOAL_OPTIONS)[number]["id"];
export type LevelId = "new" | "some" | "comfortable";

export type Questionnaire = {
  goals: GoalId[];
  daysPerWeek: 2 | 3 | 4;
  days: number[];
  minutes: 30 | 45 | 60;
  level: LevelId;
  limitations: string;
  note: string;
};

export type BuiltDay = { dayOfWeek: number; plan: WorkoutPlan };
export type BuiltWeek = { weekNumber: number; cue: string; days: BuiltDay[] };
export type BuiltProgram = { title: string; summary: string; weeks: BuiltWeek[] };

export type SwapChoice = {
  name: string;
  equipmentId: string | null;
  muscles: string;
  cues: string;
};

const GOAL_SET = new Set<string>(GOAL_OPTIONS.map((item) => item.id));

export function parseQuestionnaire(raw: unknown): Questionnaire | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const goals = Array.isArray(row.goals)
    ? row.goals.filter((item): item is GoalId => typeof item === "string" && GOAL_SET.has(item))
    : [];
  const daysPerWeek = Number(row.daysPerWeek);
  const minutes = Number(row.minutes);
  const level = row.level;
  const days = Array.isArray(row.days)
    ? [...new Set(row.days.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))]
    : [];
  if (goals.length === 0) return null;
  if (daysPerWeek !== 2 && daysPerWeek !== 3 && daysPerWeek !== 4) return null;
  if (minutes !== 30 && minutes !== 45 && minutes !== 60) return null;
  if (level !== "new" && level !== "some" && level !== "comfortable") return null;
  if (days.length !== daysPerWeek) return null;
  return {
    goals,
    daysPerWeek,
    days: days.sort((a, b) => mondayRank(a) - mondayRank(b)),
    minutes,
    level,
    limitations: text(row.limitations, 500),
    note: text(row.note, 500),
  };
}

export function defaultDays(count: 2 | 3 | 4): number[] {
  if (count === 2) return [1, 4];
  if (count === 3) return [1, 3, 5];
  return [1, 2, 4, 5];
}

export function est1rm(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weight);
  return Math.round(weight * (1 + reps / 30));
}

export function daysBetween(startKey: string, todayKey: string): number {
  const start = utcNoon(startKey);
  const today = utcNoon(todayKey);
  if (start == null || today == null) return 0;
  return Math.round((today - start) / 86400000);
}

export function currentBlockWeek(startDate: string, today: string): { week: number; complete: boolean; dayInBlock: number } {
  const dayInBlock = Math.max(0, daysBetween(startDate, today));
  const week = Math.floor(dayInBlock / 7) + 1;
  if (week > BLOCK_WEEKS) return { week: BLOCK_WEEKS, complete: true, dayInBlock };
  return { week, complete: false, dayInBlock };
}

export function buildBuiltinProgram(input: {
  questionnaire: Questionnaire;
  equipment: CatalogItem[];
  history: { name: string; weightLb: number }[];
  dateKey: string;
  who: string;
}): BuiltProgram {
  const bases = blueprints(input.questionnaire).map((day) => ({
    dayOfWeek: day.dayOfWeek,
    plan: buildBuiltinWorkout({
      prompt: day.prompt,
      goals: goalSentence(input.questionnaire),
      limitations: input.questionnaire.limitations,
      equipment: input.equipment,
      history: input.history,
      dateKey: input.dateKey,
    }),
  }));
  return assembleProgram(bases, programTitle(input.questionnaire, input.who), programSummary(input.questionnaire));
}

export function assembleProgram(bases: BuiltDay[], title: string, summary: string): BuiltProgram {
  return {
    title,
    summary,
    weeks: WEEK_CUES.map((cue, index) => ({
      weekNumber: index + 1,
      cue,
      days: bases.map((day) => ({
        dayOfWeek: day.dayOfWeek,
        plan: progressPlan(day.plan, index + 1),
      })),
    })),
  };
}

export function progressPlan(plan: WorkoutPlan, week: number): WorkoutPlan {
  const cue = WEEK_CUES[week - 1] ?? WEEK_CUES[0];
  return {
    ...plan,
    title: `${plan.title.replace(/ · Week \d$/, "")} · Week ${week}`,
    summary: cue,
    safety: SAFETY_LINE,
    exercises: plan.exercises.map((exercise, index) => progressExercise(exercise, week, index)),
  };
}

export function swapOptions(currentName: string, equipment: CatalogItem[]): SwapChoice[] {
  const current = currentName.toLowerCase();
  const machines = equipment
    .filter((item) => item.name.toLowerCase() !== current)
    .slice(0, 4)
    .map((item) => ({
      name: item.name,
      equipmentId: item.id,
      muscles: item.muscles || "See the machine",
      cues: `Use ${item.name}. Move slowly. Stop with a few reps still in you. The photo shows the machine.`,
    }));
  const body: SwapChoice[] = [
    {
      name: "Sit to stand",
      equipmentId: null,
      muscles: "Quads and glutes",
      cues: "Use a bench. Stand tall, then sit back with control. A higher seat is fine.",
    },
    {
      name: "Glute bridge",
      equipmentId: null,
      muscles: "Glutes",
      cues: "Lie on your back, feet flat. Lift the hips, pause, and lower slowly.",
    },
    {
      name: "Incline push-up",
      equipmentId: null,
      muscles: "Chest and shoulders",
      cues: "Hands on a wall or sturdy bench. Body in one line. Bend the elbows and press back.",
    },
    {
      name: "Dumbbell row",
      equipmentId: null,
      muscles: "Upper back",
      cues: "One hand on a bench. Pull a light dumbbell toward the hip. Same number each arm.",
    },
  ].filter((item) => item.name.toLowerCase() !== current);
  return [...machines, ...body].slice(0, 6);
}

export function replaceExercise(plan: WorkoutPlan, logKey: string, choice: SwapChoice): WorkoutPlan {
  return {
    ...plan,
    exercises: plan.exercises.map((exercise, index) => {
      if (exercise.logKey !== logKey) return exercise;
      return {
        ...exercise,
        logKey: slug(choice.name, index),
        name: choice.name,
        useLabel: null,
        equipmentId: choice.equipmentId,
        muscles: choice.muscles,
        cues: choice.cues,
      };
    }),
  };
}

export function adjustExercise(
  plan: WorkoutPlan,
  logKey: string,
  patch: { sets?: number; restSec?: number; reps?: string },
): WorkoutPlan {
  return {
    ...plan,
    exercises: plan.exercises.map((exercise) => {
      if (exercise.logKey !== logKey) return exercise;
      const sets = clamp(patch.sets ?? exercise.sets, 1, 5);
      const restSec = clamp(patch.restSec ?? exercise.restSec, 45, 180);
      const reps = patch.reps?.trim() || exercise.reps;
      return { ...exercise, sets, restSec, reps, suggestedReps: targetReps(reps) };
    }),
  };
}

export function tweakToday(plan: WorkoutPlan, kind: "knee" | "short" | "shoulder"): WorkoutPlan {
  let exercises = plan.exercises.map((exercise) => ({ ...exercise }));
  let summary = plan.summary;
  if (kind === "knee") {
    exercises = exercises.filter((exercise) => !/lunge|step-up|step up|leg extension/i.test(exercise.name));
    exercises = exercises.map((exercise) => ({
      ...exercise,
      sets: Math.max(2, exercise.sets - 1),
      cues: `Today: keep the range short and pain-free. ${exercise.cues}`,
    }));
    summary = "Today only. Shorter range, easier on the knees. Your 6-week plan stays the same.";
  }
  if (kind === "shoulder") {
    exercises = exercises.filter((exercise) => !/shoulder press|overhead/i.test(exercise.name));
    exercises = exercises.map((exercise) => ({
      ...exercise,
      cues: `Today: stay in a pain-free range for the shoulders. ${exercise.cues}`,
    }));
    summary = "Today only. Gentler on the shoulders. Your 6-week plan stays the same.";
  }
  if (kind === "short") {
    exercises = exercises.slice(0, 4).map((exercise) => ({ ...exercise, sets: Math.min(exercise.sets, 2) }));
    summary = "Today only. A shorter session, about 30 minutes. Your 6-week plan stays the same.";
  }
  if (exercises.length < 3) {
    exercises = plan.exercises.slice(0, 3).map((exercise) => ({
      ...exercise,
      sets: 2,
      cues: `Today: keep this easy and stop if a joint complains. ${exercise.cues}`,
    }));
  }
  return {
    ...plan,
    title: `${plan.title.replace(/ · today$/, "")} · today`,
    summary,
    durationMin: kind === "short" ? 30 : plan.durationMin,
    exercises,
  };
}

function progressExercise(exercise: WorkoutExercise, week: number, index: number): WorkoutExercise {
  const reps = exercise.reps.includes("each") || exercise.reps.includes("step") ? exercise.reps : weekReps(week);
  const sets = week === 6 ? Math.max(2, exercise.sets - 1) : exercise.sets;
  return {
    ...exercise,
    logKey: slug(exercise.name, index),
    sets,
    reps,
    suggestedReps: targetReps(reps),
    cues: `${WEEK_CUES[week - 1]} ${exercise.cues}`.slice(0, 500),
  };
}

function weekReps(week: number): string {
  return ["8-10", "8-12", "8-12", "10-12", "8-10", "8-10"][week - 1] ?? "8-12";
}

function blueprints(q: Questionnaire): { dayOfWeek: number; prompt: string }[] {
  const focuses =
    q.daysPerWeek === 2
      ? ["full body with squats and presses", "full body with hinges and rows"]
      : q.daysPerWeek === 3
        ? ["lower body", "upper body", "full body"]
        : ["lower body", "upper body", "lower body", "upper body posture"];
  const level = q.level === "new" ? "easy session for someone new to the gym." : q.level === "comfortable" ? "a confident gym session." : "a steady gym session.";
  const bones = q.goals.includes("bone") ? "Include weight-bearing moves for bones." : "";
  const mobility = q.goals.includes("mobility") ? "Keep the range comfortable and controlled." : "";
  return q.days.map((dayOfWeek, index) => ({
    dayOfWeek,
    prompt: [
      `${q.minutes}-minute ${focuses[index] ?? "full body"}.`,
      level,
      q.limitations ? `Go easy on: ${q.limitations}.` : "",
      bones,
      mobility,
      q.note,
    ]
      .filter(Boolean)
      .join(" "),
  }));
}

function programTitle(q: Questionnaire, who: string): string {
  const main = GOAL_OPTIONS.find((item) => item.id === q.goals[0])?.label ?? "Strength";
  return `${who}'s ${main.toLowerCase()} block`;
}

function programSummary(q: Questionnaire): string {
  const days = q.days.map((day) => DAY_LABELS[day]).join(", ");
  return `${q.minutes} minutes, ${q.daysPerWeek} days a week (${days}), for 6 weeks at Vim + Vigor Reserve.`;
}

function goalSentence(q: Questionnaire): string {
  return q.goals.map((id) => GOAL_OPTIONS.find((item) => item.id === id)?.label ?? id).join(", ");
}

function mondayRank(day: number): number {
  return day === 0 ? 7 : day;
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function utcNoon(key: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
}
