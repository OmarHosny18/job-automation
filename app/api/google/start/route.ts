import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { STATE_COOKIE, authUrl, gmailConfig } from "@/lib/gmail";

// GET /api/google/start?job=<id> → Google consent page. `job` is only used to come back to that page.
export function GET(req: NextRequest) {
  const job = req.nextUrl.searchParams.get("job") ?? "";
  const back = /^\d{1,18}$/.test(job) ? `/jobs/${job}` : "/";
  if (!gmailConfig()) return NextResponse.redirect(new URL(`${back}?gmail=config`, req.url));

  const state = randomBytes(32).toString("base64url");
  const res = NextResponse.redirect(authUrl(state));
  res.cookies.set(STATE_COOKIE, `${state}.${back}`, {
    httpOnly: true, sameSite: "lax", path: "/api/google", maxAge: 600,
  });
  return res;
}
