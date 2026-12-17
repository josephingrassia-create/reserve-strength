import webpush from "web-push";
import { sql } from "@/lib/db";
import { factForDate, reminderCopy } from "@/lib/facts";
import { shouldSendReminder } from "@/lib/reminders";
import { addCalendarDays, laNow, minutesOfDay, parseHHMM } from "@/lib/time";
import { asBool } from "@/server/http";

const SUBJECT = "mailto:reserve-strength@localhost";

type Keys = { publicKey: string; privateKey: string };

export async function getVapid(): Promise<Keys> {
  const existing = await sql<{ public_key: string; private_key: string }>(
    "select public_key, private_key from vapid_keys where id = 1",
  );
  if (existing[0]?.public_key && existing[0]?.private_key) {
    return { publicKey: existing[0].public_key, privateKey: existing[0].private_key };
  }
  const fresh = webpush.generateVAPIDKeys();
  const rows = await sql<{ public_key: string; private_key: string }>(
    `insert into vapid_keys (id, public_key, private_key, subject)
     values (1, $1, $2, $3)
     on conflict (id) do update set subject = vapid_keys.subject
     returning public_key, private_key`,
    [fresh.publicKey, fresh.privateKey, SUBJECT],
  );
  const row = rows[0];
  if (!row?.public_key || !row.private_key) {
    throw new Error("vapid keys missing");
  }
  return { publicKey: row.public_key, privateKey: row.private_key };
}

export async function sendToProfile(
  profileId: string,
  payload: { title: string; body: string; url?: string },
): Promise<{ sent: number; failed: number; subscriptions: number }> {
  const keys = await getVapid();
  webpush.setVapidDetails(SUBJECT, keys.publicKey, keys.privateKey);
  const subs = await sql<{ id: string; endpoint: string; p256dh: string; auth: string }>(
    "select id, endpoint, p256dh, auth from push_subscriptions where profile_id = $1",
    [profileId],
  );
  let sent = 0;
  let failed = 0;
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: payload.title, body: payload.body, url: payload.url ?? "/" }),
        { TTL: 60 * 60 * 12 },
      );
      sent += 1;
    } catch (error) {
      failed += 1;
      const status = typeof error === "object" && error && "statusCode" in error ? Number(error.statusCode) : 0;
      if (status === 404 || status === 410) {
        await sql("delete from push_subscriptions where id = $1", [sub.id]);
      }
    }
  }
  return { sent, failed, subscriptions: subs.length };
}

export async function runReminders(): Promise<void> {
  const now = laNow();
  const tomorrow = addCalendarDays(now.dateKey, 1);
  const nowMinutes = minutesOfDay(now.hour, now.minute);
  const profiles = await sql<{ id: string; reminder_enabled: unknown; reminder_time: string }>(
    "select id, reminder_enabled, reminder_time from profiles",
  );
  for (const profile of profiles) {
    const reminderMinutes = parseHHMM(profile.reminder_time) ?? 19 * 60 + 30;
    const scheduled = await sql<{ title: string }>(
      `select w.title from schedule s
       join workouts w on w.id = s.workout_id
       where s.profile_id = $1 and s.day_of_week = $2`,
      [profile.id, tomorrow.dayOfWeek],
    );
    const already = await sql(
      "select profile_id from reminder_sends where profile_id = $1 and workout_date = $2",
      [profile.id, tomorrow.dateKey],
    );
    const due = shouldSendReminder({
      enabled: asBool(profile.reminder_enabled),
      nowMinutes,
      reminderMinutes,
      tomorrowHasWorkout: scheduled.length > 0,
      alreadySent: already.length > 0,
    });
    if (!due || !scheduled[0]) continue;
    const locked = await sql(
      `insert into reminder_sends (profile_id, workout_date) values ($1, $2)
       on conflict do nothing
       returning profile_id`,
      [profile.id, tomorrow.dateKey],
    );
    if (locked.length === 0) continue;
    const copy = reminderCopy(scheduled[0].title, factForDate(tomorrow.dateKey));
    const result = await sendToProfile(profile.id, copy);
    if (result.sent === 0) {
      await sql("delete from reminder_sends where profile_id = $1 and workout_date = $2", [
        profile.id,
        tomorrow.dateKey,
      ]);
    }
  }
  await sql("delete from rate_limits where window_start < now() - interval '2 days'");
}
