import { randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

const COOKIE = "rs_home";

export async function ensureHouseholdSecret(): Promise<string> {
  const fresh = randomBytes(32).toString("hex");
  const rows = await sql<{ value: string }>(
    `insert into app_kv (key, value) values ('household', $1)
     on conflict (key) do update set value = app_kv.value
     returning value`,
    [fresh],
  );
  return rows[0]?.value ?? fresh;
}

function cookieSecure(req: Request): boolean {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").toLowerCase();
  const local = host.startsWith("127.0.0.1") || host.startsWith("localhost") || host.startsWith("[::1]");
  return !local;
}

export async function withHouseholdCookie(req: Request, body: unknown, status = 200) {
  const secret = await ensureHouseholdSecret();
  const res = NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
  res.cookies.set(COOKIE, secret, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(req),
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
  return res;
}

export async function requireHousehold(): Promise<NextResponse | null> {
  const jar = await cookies();
  const got = jar.get(COOKIE)?.value ?? "";
  const secret = await ensureHouseholdSecret();
  const a = Buffer.from(got);
  const b = Buffer.from(secret);
  if (a.length === 0 || a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json(
      { error: "Open Reserve Strength and try again." },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }
  return null;
}

export function assertBrowserWrite(req: Request): NextResponse | null {
  const site = req.headers.get("sec-fetch-site");
  if (site) {
    if (site !== "same-origin" && site !== "none") {
      return NextResponse.json({ error: "Blocked." }, { status: 403 });
    }
    return null;
  }
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") {
    return NextResponse.json({ error: "Blocked." }, { status: 403 });
  }
  return null;
}

export async function guard(req: Request, write: boolean): Promise<NextResponse | null> {
  if (write) {
    const blocked = assertBrowserWrite(req);
    if (blocked) return blocked;
  }
  return requireHousehold();
}
