import { withHouseholdCookie } from "@/server/guard";
import { handleError } from "@/server/http";
import { getBoot } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    return await withHouseholdCookie(req, await getBoot());
  } catch (error) {
    return handleError(error);
  }
}
