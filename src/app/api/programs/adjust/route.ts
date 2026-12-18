import { guard } from "@/server/guard";
import { handleError, json, readJson, requireProfile } from "@/server/http";
import { adjustProgramExercise } from "@/server/programs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const body = await readJson(req);
    return json(await adjustProgramExercise(requireProfile(body.profileId), body));
  } catch (error) {
    return handleError(error);
  }
}
