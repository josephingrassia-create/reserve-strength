import { guard } from "@/server/guard";
import { handleError, json, profileId, readJson } from "@/server/http";
import { updateProfile } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const { id } = await ctx.params;
    const profile = profileId(id);
    if (!profile) return json({ error: "Choose Mom or Dad first." }, 400);
    const body = await readJson(req);
    return json({ profile: await updateProfile(profile, body) });
  } catch (error) {
    return handleError(error);
  }
}
