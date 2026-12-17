import assert from "node:assert/strict";
import test from "node:test";
import { buildBuiltinWorkout, keywordScore } from "./builtin.ts";
import { parseMinutes } from "./plan.ts";

test("parses minutes from a plain prompt", () => {
  assert.equal(parseMinutes("45-minute lower body, easy on my knees"), 45);
  assert.equal(parseMinutes("full body, I only have 30 minutes"), 30);
  assert.equal(parseMinutes("half an hour please"), 30);
  assert.equal(parseMinutes("just a normal workout"), 45);
});

test("lower body uses a photographed leg press and skips deep knee moves", () => {
  const plan = buildBuiltinWorkout({
    prompt: "45-minute lower body, easy on my knees",
    goals: "Stay strong for hiking",
    limitations: "Right knee is cranky on stairs",
    equipment: [
      { id: "eq-leg", name: "Leg Press", category: "Machine", muscles: "quads, glutes" },
      { id: "eq-curl", name: "Seated Leg Curl", category: "Machine", muscles: "hamstrings" },
    ],
    history: [{ name: "Leg Press", weightLb: 140 }],
    dateKey: "2026-12-17",
  });
  const names = plan.exercises.map((item) => item.name);
  assert.ok(names.includes("Leg Press"));
  assert.ok(names.includes("Seated Leg Curl"));
  assert.equal(names.includes("Low step-up"), false);
  const press = plan.exercises.find((item) => item.name === "Leg Press");
  assert.equal(press?.equipmentId, "eq-leg");
  assert.equal(press?.suggestedWeightLb, 140);
  assert.match(press?.cues ?? "", /140 lb/);
  assert.equal(plan.durationMin, 45);
  assert.match(plan.title, /knee-friendly/i);
});

test("short full body stays short and does not invent machines", () => {
  const plan = buildBuiltinWorkout({
    prompt: "full body, I only have 30 minutes",
    goals: "",
    limitations: "",
    equipment: [],
    history: [],
    dateKey: "2026-12-17",
  });
  assert.equal(plan.durationMin, 30);
  assert.ok(plan.exercises.length >= 3);
  assert.ok(plan.exercises.length <= 5);
  assert.ok(plan.exercises.every((item) => item.equipmentId == null));
  assert.ok(plan.warmup.length >= 2);
  assert.ok(plan.cooldown.length >= 2);
});

test("keyword match ignores lookalike words", () => {
  assert.ok(keywordScore(["leg press"], "Hammer Strength Leg Press") > 0);
  assert.equal(keywordScore(["row"], "Leg Press"), 0);
  assert.ok(keywordScore(["row"], "Seated Row") > 0);
});
