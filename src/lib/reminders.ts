/** True on the calendar day before a workout, once local time has reached the chosen evening hour. */
export function shouldSendReminder(input: {
  enabled: boolean;
  nowMinutes: number;
  reminderMinutes: number;
  tomorrowHasWorkout: boolean;
  alreadySent: boolean;
}): boolean {
  if (!input.enabled || !input.tomorrowHasWorkout || input.alreadySent) return false;
  if (!Number.isFinite(input.nowMinutes) || !Number.isFinite(input.reminderMinutes)) return false;
  return input.nowMinutes >= input.reminderMinutes;
}
