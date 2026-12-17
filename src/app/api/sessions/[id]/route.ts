import { guard } from "@/server/guard";
import { clipId, handleError, json, requireProfile } from "@/server/http";
import { getSession } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const denied = await guard(req, false);
    if (denied) return denied;
    const { id } = await ctx.params;
    const profileId = requireProfile(new URL(req.url).searchParams.get("profileId"));
    return json({ session: await getSession(profileId, clipId(id)) });
  } catch (error) {
    return handleError(error);
  }
}
