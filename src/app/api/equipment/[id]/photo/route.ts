import { NextResponse } from "next/server";
import { guard } from "@/server/guard";
import { clipId, handleError, json } from "@/server/http";
import { equipmentPhoto } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const denied = await guard(req, false);
    if (denied) return denied;
    const { id } = await ctx.params;
    const photo = await equipmentPhoto(clipId(id));
    if (!photo) return json({ error: "No photo for that machine." }, 404);
    return new NextResponse(new Uint8Array(photo.bytes), {
      headers: {
        "content-type": photo.mime,
        "cache-control": "private, max-age=86400",
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
