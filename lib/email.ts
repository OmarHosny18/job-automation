import { randomBytes } from "node:crypto";
import { stat } from "node:fs/promises";
import { basename, extname } from "node:path";
import type { Settings } from "./settings";

type Profile = Settings["profile"];
type Template = Settings["email"];

/**
 * Placeholders (subject and body): {{title}} {{company}} {{name}} {{email}} {{phone}}
 * {{portfolio}} {{github}} {{linkedin}}. In a multi-line template (the body) a line whose placeholder is
 * empty is dropped, so "GitHub: {{github}}" disappears when no GitHub link is set; a one-line template
 * (the subject) is never dropped, the placeholder just becomes empty. Unknown {{x}} stays as typed.
 */
export const DEFAULT_TEMPLATE: Template = {
  subject: "Application for {{title}}",
  body: `Hi {{company}} team,

I'd like to apply for the {{title}} role. I finished my Computer Science degree in 2025 and work mostly on backend and full-stack projects. My CV is attached, and you can see some of my work here:

Portfolio: {{portfolio}}
GitHub: {{github}}
LinkedIn: {{linkedin}}

If my background fits what you need, I'd be glad to talk.

Best regards,
{{name}}
{{phone}}`,
};

// Follow-up text (no Settings editor; edited per draft). Same placeholders as the template.
export const FOLLOWUP_BODY = `Hi {{company}} team,

I'm following up on my application for the {{title}} role, which I sent earlier in this thread. I'm still very interested and would be glad to share anything else you need.

Best regards,
{{name}}
{{phone}}`;

export const replySubject = (s: string) => (/^re:/i.test(s.trim()) ? s.trim() : `Re: ${s.trim()}`);

export function renderTemplate(tpl: string, job: { title: string; company: string }, profile: Profile): string {
  const values: Record<string, string> = { ...profile, title: job.title, company: job.company };
  const lines = tpl.split("\n");
  return lines
    .filter((line) => lines.length === 1 || ![...line.matchAll(/\{\{(\w+)\}\}/g)].some(([, k]) => k in values && !values[k].trim()))
    .join("\n")
    .replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in values ? values[k].trim() : m));
}

// Strict on purpose: plain atext local part, no quotes or display names.
export const isValidEmail = (s: string) =>
  s.length <= 254 && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(s);

// Header injection guard: no CR/LF or other control characters can reach a header line.
export const sanitizeHeader = (s: string) => s.replace(/[\x00-\x1f\x7f\u0085\u2028\u2029]+/g, " ").trim();

// RFC 2047: non-ASCII text as UTF-8 base64 encoded-words (≤ 75 chars each, never splitting a character).
function encodeWords(s: string): string {
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const words: string[] = [];
  let chunk = "";
  for (const ch of s) {
    if (Buffer.byteLength(chunk + ch) > 45) {
      words.push(chunk);
      chunk = "";
    }
    chunk += ch;
  }
  words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w).toString("base64")}?=`).join("\r\n ");
}

const b64Lines = (data: Buffer) => data.toString("base64").replace(/.{76}(?=.)/g, "$&\r\n");

export type MimeInput = {
  from: { name: string; email: string };
  to: string;
  subject: string;
  body: string;
  attachment?: { filename: string; data: Buffer }; // always sent as application/pdf (only PDFs are allowed)
  inReplyTo?: string; // follow-ups: Message-IDs from the thread (validated by replyHeaders in lib/gmail.ts)
  references?: string;
};

// RFC 2822 multipart/mixed message → base64url (Gmail `raw`). Callers validate addresses first.
export function buildMime({ from, to, subject, body, attachment, inReplyTo, references }: MimeInput): string {
  const boundary = `b_${randomBytes(12).toString("hex")}`;
  const name = sanitizeHeader(from.name).replace(/["\\]/g, "");
  const lines = [
    `From: ${name ? `${encodeWords(name)} ` : ""}<${sanitizeHeader(from.email)}>`,
    `To: ${sanitizeHeader(to)}`,
    `Subject: ${encodeWords(sanitizeHeader(subject))}`,
    ...(inReplyTo ? [`In-Reply-To: ${sanitizeHeader(inReplyTo)}`] : []),
    ...(references ? [`References: ${sanitizeHeader(references)}`] : []),
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64Lines(Buffer.from(body.replace(/\r?\n/g, "\r\n"))),
  ];
  if (attachment) {
    const file = attachment.filename.replace(/[^\w.\- ]/g, "_");
    lines.push(
      `--${boundary}`,
      `Content-Type: application/pdf; name="${file}"`,
      `Content-Disposition: attachment; filename="${file}"`,
      "Content-Transfer-Encoding: base64",
      "",
      b64Lines(attachment.data),
    );
  }
  lines.push(`--${boundary}--`, "");
  return Buffer.from(lines.join("\r\n")).toString("base64url");
}

export const canSend = (sentLast24h: number, cap: number) => sentLast24h < cap;

export const dailyCap = () => {
  const n = Number(process.env.DAILY_SEND_CAP);
  return Number.isInteger(n) && n > 0 ? n : 10;
};

// CV from CV_PATH: must exist, be a .pdf and at most 5 MB. Errors are safe to show.
export async function cvInfo(): Promise<{ path: string; filename: string } | { error: string }> {
  const path = process.env.CV_PATH;
  if (!path) return { error: "CV_PATH is not set in .env." };
  if (extname(path).toLowerCase() !== ".pdf") return { error: "CV_PATH must point to a .pdf file." };
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) return { error: "The CV file in CV_PATH was not found." };
  if (info.size > 5 * 1024 * 1024) return { error: "The CV is larger than 5 MB." };
  return { path, filename: basename(path) };
}
