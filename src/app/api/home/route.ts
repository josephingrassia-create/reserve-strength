import { guard } from "@/server/guard";
import { handleError, json, requireProfile } from "@/server/http";
import { programHome } from "@/server/programs";
import { getHome } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const denied = await guard(req, false);
    if (denied) return denied;
    const profileId = requireProfile(new URL(req.url).searchParams.get("profileId"));
    const [home, block] = await Promise.all([getHome(profileId), programHome(profileId)]);
    return json({ ...home, ...block });
  } catch (error) {
    return handleError(error);
  }
}
