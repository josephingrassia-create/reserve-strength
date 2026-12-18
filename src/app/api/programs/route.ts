import { guard } from "@/server/guard";
import { handleError, json, readJson, requireProfile } from "@/server/http";
import { createProgram, programWeek } from "@/server/programs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const denied = await guard(req, false);
    if (denied) return denied;
    const url = new URL(req.url);
    const profileId = requireProfile(url.searchParams.get("profileId"));
    const week = Number(url.searchParams.get("week") || "1");
    return json(await programWeek(profileId, week));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const body = await readJson(req, 20_000);
    return json(await createProgram(requireProfile(body.profileId), body.questionnaire));
  } catch (error) {
    return handleError(error);
  }
}
