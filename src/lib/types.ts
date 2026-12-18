export type ProfileId = "mom" | "dad";

export type CoachInfo = {
  mode: "personal" | "builtin";
  provider: "openai" | "xai" | null;
};

export type Profile = {
  id: ProfileId;
  displayName: string;
  goals: string;
  limitations: string;
  reminderEnabled: boolean;
  reminderTime: string;
};

export type Equipment = {
  id: string;
  name: string;
  category: string;
  muscles: string;
  labeled: boolean;
  hasPhoto: boolean;
  createdAt: string;
};

export type WorkoutStep = {
  name: string;
  detail: string;
  equipmentId: string | null;
};

export type WorkoutExercise = {
  logKey: string;
  name: string;
  useLabel: string | null;
  equipmentId: string | null;
  muscles: string;
  sets: number;
  reps: string;
  suggestedReps: number;
  restSec: number;
  cues: string;
  suggestedWeightLb: number | null;
};

export type WorkoutPlan = {
  title: string;
  summary: string;
  durationMin: number;
  safety: string;
  warmup: WorkoutStep[];
  exercises: WorkoutExercise[];
  cooldown: WorkoutStep[];
};

export type Workout = {
  id: string;
  profileId: ProfileId;
  title: string;
  prompt: string;
  durationMin: number;
  plan: WorkoutPlan;
  source: "openai" | "xai" | "builtin";
  createdAt: string;
};

export type SetLog = {
  logKey: string;
  exerciseName: string;
  setNumber: number;
  weightLb: number | null;
  reps: number | null;
  effort: string | null;
};

export type Session = {
  id: string;
  profileId: ProfileId;
  workoutId: string | null;
  title: string;
  plan: WorkoutPlan;
  status: "active" | "completed";
  startedAt: string;
  completedAt: string | null;
  logs: SetLog[];
};

export const CATEGORIES = ["Machine", "Cable", "Free weights", "Bench", "Cardio", "Other"] as const;

export const SAFETY_LINE =
  "Muscle effort is welcome. Sharp pain in a joint is a stop sign. Skip that move and continue.";
