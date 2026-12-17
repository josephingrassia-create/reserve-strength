import { guard } from "@/server/guard";
import { handleError, json, readJson, requireProfile } from "@/server/http";
import { generateWorkout } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const body = await readJson(req, 20_000);
    const profileId = requireProfile(body.profileId);
    return json(await generateWorkout(profileId, body.prompt));
  } catch (error) {
    return handleError(error);
  }
}
