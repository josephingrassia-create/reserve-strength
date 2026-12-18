import assert from "node:assert/strict";
import test from "node:test";
import { WEEK_CUES, assembleProgram, buildBuiltinProgram, currentBlockWeek, parseQuestionnaire, progressPlan, tweakToday } from "./program.ts";
import { SAFETY_LINE, type WorkoutPlan } from "./types.ts";

const base: WorkoutPlan = {
  title: "Lower body",
  summary: "Legs",
  durationMin: 45,
  safety: SAFETY_LINE,
  warmup: [{ name: "March", detail: "Three easy minutes.", equipmentId: null }],
  exercises: [
    {
      logKey: "leg-press-0",
      name: "Leg Press",
      useLabel: null,
      equipmentId: "eq1",
      muscles: "Quads",
      sets: 3,
      reps: "8-12",
      suggestedReps: 10,
      restSec: 90,
      cues: "Press through the whole foot.",
      suggestedWeightLb: 140,
    },
    {
      logKey: "bridge-1",
      name: "Glute bridge",
      useLabel: null,
      equipmentId: null,
      muscles: "Glutes",
      sets: 3,
      reps: "10-12",
      suggestedReps: 11,
      restSec: 75,
      cues: "Lift the hips.",
      suggestedWeightLb: null,
    },
    {
      logKey: "bug-2",
      name: "Dead bug",
      useLabel: null,
      equipmentId: null,
      muscles: "Core",
      sets: 3,
      reps: "6 each side",
      suggestedReps: 6,
      restSec: 60,
      cues: "Slow.",
      suggestedWeightLb: null,
    },
  ],
  cooldown: [{ name: "Breathe", detail: "Four slow breaths.", equipmentId: null }],
};

test("a block is six weeks and finishes on day 42", () => {
  assert.equal(currentBlockWeek("2026-12-17", "2026-12-17").week, 1);
  assert.equal(currentBlockWeek("2026-12-17", "2026-12-23").week, 1);
  assert.equal(currentBlockWeek("2026-12-17", "2026-12-24").week, 2);
  assert.equal(currentBlockWeek("2026-12-17", "2027-01-27").week, 6);
  assert.equal(currentBlockWeek("2026-12-17", "2027-01-27").complete, false);
  const done = currentBlockWeek("2026-12-17", "2027-01-28");
  assert.equal(done.complete, true);
  assert.equal(done.week, 6);
});

test("week 6 is an easier week and the photo stays attached", () => {
  const week6 = progressPlan(base, 6);
  assert.match(week6.summary, /Easier week/);
  assert.equal(week6.exercises[0]?.sets, 2);
  assert.equal(week6.exercises[0]?.equipmentId, "eq1");
  assert.match(week6.exercises[0]?.cues ?? "", /Week 6 of 6/);
  const program = assembleProgram([{ dayOfWeek: 1, plan: base }], "Block", "Summary");
  assert.equal(program.weeks.length, 6);
  assert.equal(program.weeks[0]?.cue, WEEK_CUES[0]);
  assert.equal(program.weeks[4]?.days[0]?.plan.exercises[0]?.sets, 3);
});

test("builtin program uses the chosen days and six weeks", () => {
  const questionnaire = parseQuestionnaire({
    goals: ["strength", "bone"],
    daysPerWeek: 3,
    days: [1, 3, 5],
    minutes: 45,
    level: "some",
    limitations: "knees",
    note: "",
  });
  assert.ok(questionnaire);
  const program = buildBuiltinProgram({
    questionnaire: questionnaire!,
    equipment: [{ id: "eq-leg", name: "Leg Press", category: "Machine", muscles: "quads" }],
    history: [],
    dateKey: "2026-12-17",
    who: "Mom",
  });
  assert.equal(program.weeks.length, 6);
  assert.deepEqual(
    program.weeks[0]?.days.map((day) => day.dayOfWeek),
    [1, 3, 5],
  );
  assert.equal(program.weeks[2]?.days.length, 3);
  const lower = program.weeks[0]?.days[0]?.plan;
  assert.ok(lower && lower.exercises.length >= 3);
  assert.equal(lower?.exercises.some((item) => item.equipmentId === "eq-leg"), true);
});

test("a today tweak does not remove the machine from a copy of the plan's other moves", () => {
  const tweaked = tweakToday(base, "short");
  assert.equal(tweaked.durationMin, 30);
  assert.ok(tweaked.exercises.length <= 4);
  assert.match(tweaked.summary, /Today only/);
  assert.equal(tweaked.exercises[0]?.equipmentId, "eq1");
});
