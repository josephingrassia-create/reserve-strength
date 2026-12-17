import { guard } from "@/server/guard";
import { clipId, handleError, json, readJson } from "@/server/http";
import { deleteEquipment, updateEquipment } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const { id } = await ctx.params;
    const body = await readJson(req);
    return json({ equipment: await updateEquipment(clipId(id), body) });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const { id } = await ctx.params;
    await deleteEquipment(clipId(id));
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
