import { guard } from "@/server/guard";
import { handleError, json, readJson, requireProfile } from "@/server/http";
import { saveSubscription } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const body = await readJson(req);
    const profileId = requireProfile(body.profileId);
    const subscription = body.subscription;
    if (!subscription || typeof subscription !== "object" || Array.isArray(subscription)) {
      return json({ error: "This phone did not share a notification address." }, 400);
    }
    const record = subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    await saveSubscription(profileId, record);
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
