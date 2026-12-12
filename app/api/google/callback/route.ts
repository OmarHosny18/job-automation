import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { SCOPES, STATE_COOKIE, encrypt, exchangeCode, profileEmail } from "@/lib/gmail";

// Google redirects here with ?code&state (or ?error). Only short status codes go back to the UI.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const [state, back] = (req.cookies.get(STATE_COOKIE)?.value ?? "").split(".");
  const path = /^\/(jobs\/\d{1,18})?$/.test(back ?? "") ? back : "/";
  const done = (result: string) => {
    const res = NextResponse.redirect(new URL(`${path}?gmail=${result}`, req.url));
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/google" });
    return res;
  };

  if (!state || q.get("state") !== state) return done("state");
  if (q.get("error")) return done(q.get("error") === "access_denied" ? "denied" : "failed");
  const code = q.get("code");
  if (!code) return done("failed");

  try {
    const t = await exchangeCode(code);
    if (!SCOPES.every((s) => t.scopes.includes(s))) return done("scope");
    const email = await profileEmail(t.accessToken);
    const enc = encrypt(t.refreshToken);
    await sql`
      INSERT INTO google_auth (id, email, refresh_token_enc) VALUES (1, ${email}, ${enc})
      ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, refresh_token_enc = EXCLUDED.refresh_token_enc, updated_at = now()`;
    return done("connected");
  } catch (err) {
    // fetchJson errors carry only status + host, never tokens or Google's response body.
    console.error("[gmail] connect failed:", err instanceof Error ? err.message : "unknown error");
    return done("failed");
  }
}
