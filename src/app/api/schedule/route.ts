import { guard } from "@/server/guard";
import { clipId, handleError, json, readJson, requireProfile } from "@/server/http";
import { clearSchedule, setSchedule } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const body = await readJson(req);
    const profileId = requireProfile(body.profileId);
    const day = Number(body.dayOfWeek);
    return json(await setSchedule(profileId, day, clipId(body.workoutId)));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const url = new URL(req.url);
    const profileId = requireProfile(url.searchParams.get("profileId"));
    const day = Number(url.searchParams.get("day"));
    return json(await clearSchedule(profileId, day));
  } catch (error) {
    return handleError(error);
  }
}
