import { guard } from "@/server/guard";
import { clipId, handleError, json, readJson, requireProfile } from "@/server/http";
import { completeSession } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const { id } = await ctx.params;
    const body = await readJson(req);
    const profileId = requireProfile(body.profileId);
    return json({ session: await completeSession(profileId, clipId(id)) });
  } catch (error) {
    return handleError(error);
  }
}
