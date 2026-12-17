import { guard } from "@/server/guard";
import { handleError, json, requireProfile } from "@/server/http";
import { getHome } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const denied = await guard(req, false);
    if (denied) return denied;
    const profileId = requireProfile(new URL(req.url).searchParams.get("profileId"));
    return json(await getHome(profileId));
  } catch (error) {
    return handleError(error);
  }
}
