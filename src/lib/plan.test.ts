import assert from "node:assert/strict";
import test from "node:test";
import { coercePlan, parseModelJson } from "./plan.ts";

test("reads fenced model json", () => {
  const value = parseModelJson('Sure\n```json\n{"title":"Day","exercises":[]}\n```');
  assert.equal((value as { title: string }).title, "Day");
});

test("coerce keeps real machines and drops invented ids", () => {
  const plan = coercePlan(
    {
      title: "Lower",
      summary: "Legs",
      durationMin: 40,
      warmup: [{ name: "March", detail: "Two easy minutes." }],
      cooldown: [{ name: "Breathe", detail: "Four slow breaths." }],
      exercises: [
        { name: "Leg Press", equipmentId: "real", sets: 3, reps: "10", restSec: 90, cues: "Slow.", muscles: "Quads" },
        { name: "Mystery", equipmentId: "nope", sets: 9, reps: "8-12", restSec: 10, cues: "Go.", muscles: "" },
        { name: "Row", equipmentId: null, sets: 2, reps: "12", restSec: 60, cues: "Tall.", muscles: "Back" },
      ],
    },
    {
      equipment: [{ id: "real", name: "Leg Press", muscles: "quads" }],
      history: [{ name: "Row", weightLb: 40 }],
      fallbackDuration: 45,
    },
  );
  assert.ok(plan);
  assert.equal(plan?.exercises[0]?.equipmentId, "real");
  assert.equal(plan?.exercises[1]?.equipmentId, null);
  assert.equal(plan?.exercises[1]?.sets, 5);
  assert.equal(plan?.exercises[1]?.restSec, 30);
  assert.equal(plan?.exercises[2]?.suggestedWeightLb, 40);
});

test("coerce rejects a plan that is too thin", () => {
  assert.equal(coercePlan({ exercises: [{ name: "Only one" }] }, { equipment: [], history: [], fallbackDuration: 45 }), null);
});
