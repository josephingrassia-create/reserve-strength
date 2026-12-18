import { guard } from "@/server/guard";
import { clipId, handleError, json, readJson, requireProfile } from "@/server/http";
import { startSession } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const body = await readJson(req);
    const profileId = requireProfile(body.profileId);
    const tweak = body.tweak === "knee" || body.tweak === "short" || body.tweak === "shoulder" ? body.tweak : undefined;
    return json({ session: await startSession(profileId, clipId(body.workoutId), tweak) });
  } catch (error) {
    return handleError(error);
  }
}
