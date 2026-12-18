import { guard } from "@/server/guard";
import { handleError, json, readJson, requireProfile } from "@/server/http";
import { restoreProgram } from "@/server/programs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const body = await readJson(req);
    return json(await restoreProgram(requireProfile(body.profileId), Number(body.weekNumber) || 1));
  } catch (error) {
    return handleError(error);
  }
}
