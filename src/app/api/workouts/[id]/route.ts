import { guard } from "@/server/guard";
import { clipId, handleError, json, requireProfile } from "@/server/http";
import { deleteWorkout } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const { id } = await ctx.params;
    const profileId = requireProfile(new URL(req.url).searchParams.get("profileId"));
    await deleteWorkout(profileId, clipId(id));
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
