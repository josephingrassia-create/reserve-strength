import { factForDate } from "./facts";
import {
  flagsFromText,
  focusFromText,
  norm,
  parseMinutes,
  slug,
  suggestWeight,
  targetReps,
} from "./plan";
import { SAFETY_LINE, type WorkoutExercise, type WorkoutPlan, type WorkoutStep } from "./types";

export type CatalogItem = {
  id: string;
  name: string;
  category: string;
  muscles: string;
};

type Joint = "ok" | "caution" | "avoid";
type Focus = "lower" | "upper" | "full" | "push" | "pull" | "core";
type Pattern = "squat" | "hinge" | "lunge" | "push" | "pull" | "press" | "curl" | "calf" | "carry" | "core";

type Template = {
  id: string;
  name: string;
  pattern: Pattern;
  focus: Focus[];
  muscles: string;
  cues: string;
  kneeCue?: string;
  shoulderCue?: string;
  backCue?: string;
  reps: string;
  knee: Joint;
  shoulder: Joint;
  back: Joint;
  order: number;
  keywords: string[];
  fallback: boolean;
};

const TEMPLATES: Template[] = [
  {
    id: "leg-press",
    name: "Leg press",
    pattern: "squat",
    focus: ["lower", "full"],
    muscles: "Quads and glutes",
    cues: "Set the seat so the knees bend to a comfortable angle, not jammed into the chest. Press through the whole foot. Do not lock the knees hard at the top.",
    kneeCue: "Keep the range shorter if the knees complain. A higher start is still useful.",
    reps: "8-12",
    knee: "caution",
    shoulder: "ok",
    back: "ok",
    order: 10,
    keywords: ["leg press", "hack squat", "belt squat", "pendulum squat", "squat machine"],
    fallback: false,
  },
  {
    id: "sit-to-stand",
    name: "Sit to stand",
    pattern: "squat",
    focus: ["lower", "full"],
    muscles: "Quads and glutes",
    cues: "Use a bench or box. Stand up tall, then sit back with control. Use your hands if you need them. That still counts.",
    kneeCue: "Raise the seat if a deep sit bothers the knees.",
    reps: "8-12",
    knee: "caution",
    shoulder: "ok",
    back: "ok",
    order: 12,
    keywords: [],
    fallback: true,
  },
  {
    id: "hip-hinge",
    name: "Hip hinge",
    pattern: "hinge",
    focus: ["lower", "full"],
    muscles: "Hamstrings and glutes",
    cues: "Soft knees, proud chest. Push the hips back like you are closing a car door with your backside. Slide the hands down the thighs, or hold light dumbbells. Stand by squeezing the glutes.",
    backCue: "Shorten the range. The back stays long and quiet. If it tugs, stop higher.",
    reps: "8-12",
    knee: "ok",
    shoulder: "ok",
    back: "caution",
    order: 20,
    keywords: ["romanian", "deadlift", "dumbbell", "kettlebell", "barbell", "trap bar"],
    fallback: true,
  },
  {
    id: "glute-bridge",
    name: "Glute bridge",
    pattern: "hinge",
    focus: ["lower", "full", "core"],
    muscles: "Glutes and hamstrings",
    cues: "Lie on your back, feet flat. Lift the hips until the body makes a straight line from shoulders to knees. Pause, then lower slowly.",
    reps: "10-12",
    knee: "ok",
    shoulder: "ok",
    back: "ok",
    order: 22,
    keywords: ["hip thrust", "glute bridge", "glute drive"],
    fallback: true,
  },
  {
    id: "leg-curl",
    name: "Leg curl",
    pattern: "curl",
    focus: ["lower", "full"],
    muscles: "Hamstrings",
    cues: "Curl the pad toward you in a smooth arc. Pause at the top. Lower slowly. The hips stay still.",
    kneeCue: "Hamstrings help support the knee. Keep the motion smooth, not yanked.",
    reps: "10-12",
    knee: "ok",
    shoulder: "ok",
    back: "ok",
    order: 30,
    keywords: ["leg curl", "hamstring curl", "seated curl", "lying curl"],
    fallback: false,
  },
  {
    id: "step-up",
    name: "Low step-up",
    pattern: "lunge",
    focus: ["lower", "full"],
    muscles: "Quads and glutes",
    cues: "Use a low step you can control. Put the whole foot on it. Drive through the heel. The knee tracks over the middle of the foot.",
    reps: "8 each leg",
    knee: "avoid",
    shoulder: "ok",
    back: "ok",
    order: 40,
    keywords: ["step up", "step-up", "split squat", "lunge"],
    fallback: false,
  },
  {
    id: "calf",
    name: "Calf raise",
    pattern: "calf",
    focus: ["lower", "full"],
    muscles: "Calves",
    cues: "Hold a rail or machine handle. Rise onto the balls of the feet, pause, and lower slowly. Keep a slight bend in the knees.",
    reps: "12-15",
    knee: "ok",
    shoulder: "ok",
    back: "ok",
    order: 50,
    keywords: ["calf"],
    fallback: true,
  },
  {
    id: "chest-press",
    name: "Chest press",
    pattern: "push",
    focus: ["upper", "full", "push"],
    muscles: "Chest and triceps",
    cues: "Feet flat, ribs down. Press until the arms are long without snapping the elbows. Lower until the upper arms are near the body, not forced deep.",
    shoulderCue: "Keep the elbows a little closer to the sides. Stop before the shoulders feel pinched.",
    reps: "8-12",
    knee: "ok",
    shoulder: "caution",
    back: "ok",
    order: 14,
    keywords: ["chest press", "bench press", "pec deck", "chest fly", "cable fly", "crossover"],
    fallback: false,
  },
  {
    id: "wall-pushup",
    name: "Incline push-up",
    pattern: "push",
    focus: ["upper", "full", "push"],
    muscles: "Chest and shoulders",
    cues: "Hands on a wall, rail, or sturdy bench. Body in one line. Bend the elbows and press back. The closer the feet are to the hands, the harder it is. Choose a height you can control.",
    shoulderCue: "Keep the hands a bit wide and do not sink the chest past comfort.",
    reps: "8-12",
    knee: "ok",
    shoulder: "caution",
    back: "ok",
    order: 16,
    keywords: [],
    fallback: true,
  },
  {
    id: "row",
    name: "Seated row",
    pattern: "pull",
    focus: ["upper", "full", "pull"],
    muscles: "Upper back",
    cues: "Sit tall. Pull the handle toward the lower ribs. Squeeze the shoulder blades, then let the arms reach long without rounding the back.",
    backCue: "Stay upright. If the low back wants to sway, use a lighter weight.",
    reps: "8-12",
    knee: "ok",
    shoulder: "ok",
    back: "caution",
    order: 24,
    keywords: ["seated row", "cable row", "machine row", "chest supported row", "low row", "row"],
    fallback: false,
  },
  {
    id: "band-row",
    name: "Dumbbell row",
    pattern: "pull",
    focus: ["upper", "full", "pull"],
    muscles: "Upper back",
    cues: "One hand on a bench. Pull a dumbbell toward the hip, elbow close to the body. Lower slowly. Do the same number on each side.",
    reps: "8-12 each arm",
    knee: "ok",
    shoulder: "ok",
    back: "caution",
    order: 26,
    keywords: ["dumbbell"],
    fallback: true,
  },
  {
    id: "pulldown",
    name: "Lat pulldown",
    pattern: "pull",
    focus: ["upper", "full", "pull"],
    muscles: "Back and biceps",
    cues: "Grip a comfortable width. Pull the bar toward the upper chest, not behind the neck. Chest lifts a little. Let the arms return long.",
    shoulderCue: "Use a wider grip only if the shoulders like it. A closer grip is fine.",
    reps: "8-12",
    knee: "ok",
    shoulder: "caution",
    back: "ok",
    order: 28,
    keywords: ["pulldown", "pull down", "lat pull", "assisted pull", "pull-up", "pullup"],
    fallback: false,
  },
  {
    id: "shoulder-press",
    name: "Shoulder press",
    pattern: "press",
    focus: ["upper", "push"],
    muscles: "Shoulders",
    cues: "Press from shoulder height to just above the head. Do not lean back. If the path feels cramped, lower the seat or skip it.",
    reps: "8-10",
    knee: "ok",
    shoulder: "avoid",
    back: "caution",
    order: 36,
    keywords: ["shoulder press", "overhead press", "military press"],
    fallback: false,
  },
  {
    id: "carry",
    name: "Suitcase carry",
    pattern: "carry",
    focus: ["full", "upper", "core"],
    muscles: "Grip, core, and legs",
    cues: "Hold one dumbbell at your side. Walk tall for about 20 slow steps. Switch hands. Do not lean away from the weight.",
    reps: "20 steps each hand",
    knee: "ok",
    shoulder: "ok",
    back: "caution",
    order: 60,
    keywords: ["farmer", "trap bar"],
    fallback: true,
  },
  {
    id: "dead-bug",
    name: "Dead bug",
    pattern: "core",
    focus: ["full", "lower", "upper", "core", "push", "pull"],
    muscles: "Deep core",
    cues: "On your back, arms toward the ceiling, knees bent. Reach one arm and the opposite leg away while the low back stays gently down. Move slowly. Switch sides.",
    reps: "6 each side",
    knee: "ok",
    shoulder: "ok",
    back: "ok",
    order: 70,
    keywords: [],
    fallback: true,
  },
  {
    id: "bird-dog",
    name: "Bird dog",
    pattern: "core",
    focus: ["full", "lower", "core", "pull"],
    muscles: "Core and back",
    cues: "On hands and knees, reach one arm forward and the opposite leg back. Pause. Return. Keep the hips quiet. A shorter reach is fine.",
    reps: "6 each side",
    knee: "caution",
    shoulder: "ok",
    back: "ok",
    order: 72,
    keywords: [],
    fallback: true,
  },
];

const CARDIO_WORDS = ["bike", "cycle", "recumbent", "treadmill", "rower", "elliptical", "stair"];

export function buildBuiltinWorkout(input: {
  prompt: string;
  goals: string;
  limitations: string;
  equipment: CatalogItem[];
  history: { name: string; weightLb: number }[];
  dateKey: string;
}): WorkoutPlan {
  const context = `${input.prompt}\n${input.goals}\n${input.limitations}`;
  const flags = flagsFromText(context);
  const focus = focusFromText(input.prompt || input.goals || "full body");
  const durationMin = parseMinutes(input.prompt);
  const size = sessionSize(durationMin, flags.easy);
  const picked = pickTemplates(focus, flags, input.equipment, size.count);
  const exercises = picked.map((item, index) => toExercise(item.template, item.equipment, index, size, flags, input.history));
  const title = titleFor(focus, flags, durationMin);
  const summary = summaryFor(focus, flags, durationMin, input.goals);
  return {
    title,
    summary,
    durationMin,
    safety: SAFETY_LINE,
    warmup: warmupFor(focus, flags, input.equipment),
    exercises,
    cooldown: cooldownFor(flags),
  };
}

export function sessionSize(minutes: number, easy: boolean): { count: number; sets: number; restSec: number } {
  let count = 6;
  let sets = 3;
  let restSec = 90;
  if (minutes <= 25) {
    count = 4;
    sets = 2;
    restSec = 60;
  } else if (minutes <= 35) {
    count = 5;
    sets = 2;
    restSec = 75;
  } else if (minutes >= 60) {
    count = 7;
    sets = 3;
    restSec = 90;
  }
  if (easy) {
    sets = Math.min(sets, 2);
    restSec = Math.max(restSec, 75);
  }
  return { count, sets, restSec };
}

function pickTemplates(
  focus: Focus,
  flags: { knee: boolean; shoulder: boolean; back: boolean },
  equipment: CatalogItem[],
  count: number,
): { template: Template; equipment: CatalogItem | null }[] {
  const pool = TEMPLATES.filter((template) => template.focus.includes(focus)).filter((template) => !blocked(template, flags));
  const chosen: { template: Template; equipment: CatalogItem | null }[] = [];
  const usedPatterns = new Set<Pattern>();
  const usedIds = new Set<string>();

  const matched = pool
    .map((template) => {
      const hit = bestEquipment(template, equipment, usedIds);
      return { template, equipment: hit?.item ?? null, score: hit?.score ?? 0 };
    })
    .filter((item) => item.equipment && item.score > 0)
    .sort((a, b) => b.score - a.score || a.template.order - b.template.order);

  for (const item of matched) {
    if (chosen.length >= count) break;
    if (usedPatterns.has(item.template.pattern)) continue;
    if (!item.equipment || usedIds.has(item.equipment.id)) continue;
    chosen.push({ template: item.template, equipment: item.equipment });
    usedPatterns.add(item.template.pattern);
    usedIds.add(item.equipment.id);
  }

  const defaults = pool.filter((template) => template.fallback).sort((a, b) => a.order - b.order);
  for (const template of defaults) {
    if (chosen.length >= count) break;
    if (usedPatterns.has(template.pattern)) continue;
    if (chosen.some((item) => item.template.id === template.id)) continue;
    chosen.push({ template, equipment: null });
    usedPatterns.add(template.pattern);
  }

  for (const template of [...pool].filter((item) => item.fallback).sort((a, b) => a.order - b.order)) {
    if (chosen.length >= count) break;
    if (chosen.some((item) => item.template.id === template.id)) continue;
    const machineAlreadyCovers = chosen.some((item) => item.template.pattern === template.pattern && item.equipment);
    if (machineAlreadyCovers) continue;
    chosen.push({ template, equipment: null });
  }

  return chosen.sort((a, b) => a.template.order - b.template.order).slice(0, count);
}

function blocked(template: Template, flags: { knee: boolean; shoulder: boolean; back: boolean }): boolean {
  if (flags.knee && template.knee === "avoid") return true;
  if (flags.shoulder && template.shoulder === "avoid") return true;
  if (flags.back && template.back === "avoid") return true;
  return false;
}

function bestEquipment(
  template: Template,
  equipment: CatalogItem[],
  used: Set<string>,
): { item: CatalogItem; score: number } | null {
  let best: { item: CatalogItem; score: number } | null = null;
  for (const item of equipment) {
    if (used.has(item.id)) continue;
    const score = keywordScore(template.keywords, `${item.name} ${item.muscles}`);
    if (score <= 0) continue;
    if (!best || score > best.score) best = { item, score };
  }
  return best;
}

export function keywordScore(keywords: string[], haystack: string): number {
  const hay = ` ${norm(haystack)} `;
  let score = 0;
  for (const keyword of keywords) {
    const key = norm(keyword);
    if (!key) continue;
    if (hay.includes(` ${key} `)) score += key.length;
  }
  return score;
}

function toExercise(
  template: Template,
  equipment: CatalogItem | null,
  index: number,
  size: { sets: number; restSec: number },
  flags: { knee: boolean; shoulder: boolean; back: boolean; easy: boolean },
  history: { name: string; weightLb: number }[],
): WorkoutExercise {
  const specific = Boolean(equipment && equipment.category !== "Free weights" && template.keywords.length > 0);
  const name = specific && equipment ? equipment.name : template.name;
  const cues = [
    template.cues,
    flags.knee ? template.kneeCue : "",
    flags.shoulder ? template.shoulderCue : "",
    flags.back ? template.backCue : "",
    flags.easy ? "Leave about 3 reps in the tank. You should be able to say a short sentence." : "The last few reps can be hard. They should still look like the first ones.",
  ]
    .filter(Boolean)
    .join(" ");
  const weightName = equipment?.name ?? name;
  const suggested = suggestWeight(weightName, history) ?? suggestWeight(name, history);
  const weightCue = suggested ? ` Last time you used ${formatLb(suggested)}. Start there if it felt good, or a little lighter.` : "";
  return {
    logKey: slug(name, index),
    name,
    useLabel: equipment && norm(equipment.name) !== norm(name) ? equipment.name : null,
    equipmentId: equipment?.id ?? null,
    muscles: equipment?.muscles || template.muscles,
    sets: size.sets,
    reps: template.reps,
    suggestedReps: targetReps(template.reps),
    restSec: size.restSec,
    cues: (cues + weightCue).trim(),
    suggestedWeightLb: suggested,
  };
}

function warmupFor(
  focus: Focus,
  flags: { knee: boolean; shoulder: boolean },
  equipment: CatalogItem[],
): WorkoutStep[] {
  const cardio = equipment.find((item) => CARDIO_WORDS.some((word) => norm(item.name).includes(word)));
  const first: WorkoutStep = cardio
    ? {
        name: `Easy ${cardio.name}`,
        detail: "Three easy minutes. You should be able to talk in full sentences. This is a warm-up, not a workout.",
        equipmentId: cardio.id,
      }
    : {
        name: "Easy march",
        detail: "March in place or walk the gym floor for three minutes. Swing the arms. Breathe through the nose if you can.",
        equipmentId: null,
      };
  const second: WorkoutStep =
    focus === "upper" || focus === "push" || focus === "pull"
      ? {
          name: "Arm circles and wall slides",
          detail: flags.shoulder
            ? "Small arm circles, pain-free range only. Then stand tall and slide the hands up a wall as high as is comfortable."
            : "Ten easy arm circles each way. Then ten wall slides: back lightly on a wall, slide the arms up and down.",
          equipmentId: null,
        }
      : {
          name: "Hip hinges and sit-to-stands",
          detail: flags.knee
            ? "Ten slow hip hinges with hands on the thighs. Then six easy sit-to-stands from a higher seat."
            : "Ten slow hip hinges with hands on the thighs. Then eight easy sit-to-stands.",
          equipmentId: null,
        };
  return [first, second];
}

function cooldownFor(flags: { knee: boolean; shoulder: boolean }): WorkoutStep[] {
  return [
    flags.knee
      ? {
          name: "Calf and hamstring stretch",
          detail: "Hold a rail. One foot back, heel down, 20 seconds each side. Then a gentle hamstring stretch with the knee softly bent.",
          equipmentId: null,
        }
      : {
          name: "Figure-four stretch",
          detail: "Lie down or sit tall. Cross one ankle over the other knee. Gently open the hip for 20 seconds. Switch sides. Skip it if the knee pinches.",
          equipmentId: null,
        },
    {
      name: "Chest opener",
      detail: flags.shoulder
        ? "Clasp the hands behind the back only if it feels easy. Otherwise, stand in a doorway and rest the forearms on the frame for 20 seconds."
        : "Stand in a doorway, forearms on the frame, and gently step through until the chest opens. 20 seconds. Breathe.",
      equipmentId: null,
    },
    {
      name: "Slow breaths",
      detail: "Four slow breaths. Longer out than in. You are done when the heart rate feels ordinary again.",
      equipmentId: null,
    },
  ];
}

function titleFor(focus: Focus, flags: { knee: boolean; shoulder: boolean; easy: boolean }, minutes: number): string {
  const easy = flags.easy ? "easy " : "";
  if (focus === "lower" && flags.knee) return `${minutes}-minute knee-friendly lower body`;
  if (focus === "upper" && flags.shoulder) return `${minutes}-minute shoulder-friendly upper body`;
  if (focus === "lower") return `${minutes}-minute ${easy}lower body`.replace("  ", " ");
  if (focus === "upper") return `${minutes}-minute ${easy}upper body`.replace("  ", " ");
  if (focus === "push") return `${minutes}-minute pushing workout`;
  if (focus === "pull") return `${minutes}-minute pulling workout`;
  if (focus === "core") return `${minutes}-minute core and posture`;
  return `${minutes}-minute ${easy}full body`.replace("  ", " ");
}

function summaryFor(focus: Focus, flags: { easy: boolean }, minutes: number, goals: string): string {
  const aim = goals.trim() ? ` Aimed at: ${goals.trim().slice(0, 120)}` : "";
  const pace = flags.easy ? "Leave a few reps in the tank." : "Work up to a weight that is challenging and still tidy.";
  const where =
    focus === "lower"
      ? "Legs and hips, with a short core finisher."
      : focus === "upper"
        ? "Push, pull, and posture."
        : "A mix of legs, pushing, pulling, and core.";
  return `${minutes} minutes at Vim + Vigor Reserve. ${where} ${pace}${aim}`;
}

function formatLb(value: number): string {
  return Number.isInteger(value) ? `${value} lb` : `${value} lb`;
}

export function finishFact(dateKey: string): string {
  return factForDate(dateKey);
}
