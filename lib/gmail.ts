import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { fetchJson } from "./util";

// Docs: developers.google.com/identity/protocols/oauth2/web-server (auth + token endpoints),
// developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send, users/getProfile and
// users.threads/get (format=metadata is allowed with gmail.metadata; full/raw are not).
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
export const STATE_COOKIE = "g_oauth"; // OAuth state + return path, httpOnly
export const SCOPES = ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.metadata"];

export function gmailConfig() {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, TOKEN_ENC_KEY: key } = process.env;
  const appUrl = process.env.APP_URL || "http://localhost:3001";
  if (!clientId || !clientSecret || !key) return null;
  return { clientId, clientSecret, redirectUri: `${appUrl}/api/google/callback` };
}

function config() {
  const c = gmailConfig();
  if (!c) throw new Error("Gmail is not configured. Fill in the Gmail block in .env.");
  return c;
}

export function authUrl(state: string): string {
  const c = config();
  const params = new URLSearchParams({
    client_id: c.clientId,
    redirect_uri: c.redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline", // returns a refresh token
    prompt: "consent", // always issue a new refresh token, even if access was granted before
    state,
  });
  return `${AUTH_URL}?${params}`;
}

type TokenResponse = { access_token: string; refresh_token?: string; scope?: string };

const token = (params: Record<string, string>) => {
  const c = config();
  const body = new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, ...params });
  return fetchJson<TokenResponse>(TOKEN_URL, { method: "POST", body });
};

export async function exchangeCode(code: string): Promise<{ refreshToken: string; accessToken: string; scopes: string[] }> {
  const t = await token({ code, grant_type: "authorization_code", redirect_uri: config().redirectUri });
  if (!t.refresh_token) throw new Error("No refresh token returned");
  return { refreshToken: t.refresh_token, accessToken: t.access_token, scopes: (t.scope ?? "").split(" ") };
}

export async function accessToken(refreshToken: string): Promise<string> {
  try {
    return (await token({ refresh_token: refreshToken, grant_type: "refresh_token" })).access_token;
  } catch {
    throw new Error("Could not refresh Gmail access. Try again, or reconnect Gmail.");
  }
}

const auth = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}` });

// users.getProfile needs gmail.metadata (gmail.send alone is not enough).
export async function profileEmail(accessToken: string): Promise<string> {
  return (await fetchJson<{ emailAddress: string }>(`${GMAIL}/profile`, { headers: auth(accessToken) })).emailAddress;
}

// threadId sends a reply into an existing thread (the message also needs In-Reply-To/References and the same Subject).
export async function sendRaw(accessToken: string, raw: string, threadId?: string): Promise<{ id: string; threadId: string }> {
  return fetchJson(`${GMAIL}/messages/send`, {
    method: "POST",
    headers: { ...auth(accessToken), "Content-Type": "application/json" },
    body: JSON.stringify({ raw, threadId }),
  });
}

export type ThreadMessage = { labelIds?: string[]; internalDate?: string; payload?: { headers?: { name: string; value: string }[] } };

// Headers and labels only (no bodies). Header values are untrusted.
export async function getThread(accessToken: string, threadId: string): Promise<ThreadMessage[]> {
  const q = new URLSearchParams([["format", "metadata"], ["metadataHeaders", "From"], ["metadataHeaders", "Message-ID"]]);
  const t = await fetchJson<{ messages?: unknown }>(`${GMAIL}/threads/${encodeURIComponent(threadId)}?${q}`, { headers: auth(accessToken) });
  return Array.isArray(t.messages) ? t.messages : [];
}

const header = (m: ThreadMessage, name: string) => m.payload?.headers?.find((h) => h.name?.toLowerCase() === name)?.value ?? "";
const fromUser = (m: ThreadMessage) => m.labelIds?.some((l) => l === "SENT" || l === "DRAFT") ?? false;
const BOUNCE = /\b(mailer-daemon|postmaster)@/i;

// When the first reply arrived: the first message the user didn't send (SENT/DRAFT label), ignoring bounces.
export function findReply(messages: ThreadMessage[]): Date | null {
  const m = messages.find((x) => !fromUser(x) && !BOUNCE.test(header(x, "from")));
  if (!m) return null;
  const ms = Number(m.internalDate);
  return Number.isFinite(ms) && ms > 0 ? new Date(ms) : new Date();
}

// RFC 2822 reply headers from the thread's Message-IDs; malformed ids (untrusted) are dropped.
export function replyHeaders(messages: ThreadMessage[]): { inReplyTo?: string; references?: string } {
  const ids = messages
    .filter((m) => !m.labelIds?.includes("DRAFT"))
    .map((m) => header(m, "message-id").trim())
    .filter((id) => /^<[\x21-\x3b\x3d\x3f-\x7e]+@[\x21-\x3b\x3d\x3f-\x7e]+>$/.test(id))
    .slice(-10); // keeps the References line well under the 998-char limit
  return ids.length ? { inReplyTo: ids.at(-1), references: ids.join(" ") } : {};
}

// Refresh token at rest: AES-256-GCM, stored as base64(iv | tag | ciphertext).
function encKey(): Buffer {
  const key = Buffer.from(process.env.TOKEN_ENC_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("TOKEN_ENC_KEY must be 32 bytes, base64-encoded");
  return key;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

export function decrypt(stored: string): string {
  const buf = Buffer.from(stored, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encKey(), buf.subarray(0, 12), { authTagLength: 16 });
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
}
