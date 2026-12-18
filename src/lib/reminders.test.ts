import assert from "node:assert/strict";
import test from "node:test";
import { factForDate, reminderCopy } from "./facts.ts";
import { shouldSendReminder } from "./reminders.ts";
import { addCalendarDays, parseHHMM } from "./time.ts";

test("sends after the chosen evening time the day before a workout", () => {
  const reminder = parseHHMM("19:30");
  assert.equal(reminder, 19 * 60 + 30);
  assert.equal(
    shouldSendReminder({
      enabled: true,
      nowMinutes: 19 * 60 + 30,
      reminderMinutes: reminder!,
      tomorrowHasWorkout: true,
      alreadySent: false,
    }),
    true,
  );
  assert.equal(
    shouldSendReminder({
      enabled: true,
      nowMinutes: 19 * 60 + 29,
      reminderMinutes: reminder!,
      tomorrowHasWorkout: true,
      alreadySent: false,
    }),
    false,
  );
  assert.equal(
    shouldSendReminder({
      enabled: true,
      nowMinutes: 21 * 60,
      reminderMinutes: reminder!,
      tomorrowHasWorkout: false,
      alreadySent: false,
    }),
    false,
  );
  assert.equal(
    shouldSendReminder({
      enabled: false,
      nowMinutes: 21 * 60,
      reminderMinutes: reminder!,
      tomorrowHasWorkout: true,
      alreadySent: false,
    }),
    false,
  );
});

test("tomorrow's calendar day rolls the weekday", () => {
  const next = addCalendarDays("2026-12-17", 1);
  assert.equal(next.dateKey, "2026-12-18");
  assert.equal(next.dayOfWeek, 5);
});

test("facts rotate and reminder copy mentions the bag", () => {
  const fact = factForDate("2026-12-17");
  assert.equal(factForDate("2026-12-17"), fact);
  assert.notEqual(factForDate("2026-12-18"), "");
  const copy = reminderCopy("Lower body", fact);
  assert.match(copy.title, /Tomorrow: Lower body/);
  assert.match(copy.body, /gym bag/);
  assert.match(copy.body, new RegExp(fact.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});
