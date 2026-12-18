import { guard } from "@/server/guard";
import { handleError, HttpError, json, readJson } from "@/server/http";
import { addNamedEquipment, addPhotoEquipment, listEquipment } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILES = 8;
const MAX_BYTES = 2_500_000;

export async function GET(req: Request) {
  try {
    const denied = await guard(req, false);
    if (denied) return denied;
    return json({ equipment: await listEquipment() });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(req: Request) {
  try {
    const denied = await guard(req, true);
    if (denied) return denied;
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = await readJson(req);
      const item = await addNamedEquipment(body);
      return json({ equipment: [item] });
    }
    const form = await req.formData();
    const files = form.getAll("photos").filter((item): item is File => item instanceof File);
    if (files.length === 0) throw new HttpError(400, "Choose one or more photos.");
    if (files.length > MAX_FILES) throw new HttpError(400, "Add up to 8 photos at a time.");
    const equipment = [];
    let skipped = 0;
    for (const file of files) {
      const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
      if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/webp") {
        skipped += 1;
        continue;
      }
      if (file.size > MAX_BYTES) {
        skipped += 1;
        continue;
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      if (bytes.length > MAX_BYTES) {
        skipped += 1;
        continue;
      }
      equipment.push(await addPhotoEquipment({ mime, base64: bytes.toString("base64") }));
    }
    if (equipment.length === 0) {
      throw new HttpError(400, "Use JPEG, PNG, or WebP photos, each under a few megabytes.");
    }
    return json({
      equipment,
      skipped,
      message: skipped ? "A few photos were skipped. JPEG or PNG works best." : "",
    });
  } catch (error) {
    return handleError(error);
  }
}
