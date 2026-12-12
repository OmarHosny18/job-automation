import { createHash } from "node:crypto";
import type { Job } from "./types";
import { extractEmail } from "./util";

const MAX_CHARS = 20_000;

// Pasted job text (untrusted) -> Job. Throws Error with a message safe to show the user.
export function parsePastedJob(text: string, url?: string): Job {
  const body = typeof text === "string" ? text.trim() : "";
  if (!body) throw new Error("Paste the job text first.");
  if (body.length > MAX_CHARS) throw new Error(`Job text is too long (max ${MAX_CHARS} characters).`);
  const link = url?.trim() || "";
  if (link && !/^https?:\/\/\S+$/i.test(link)) throw new Error("URL must start with http:// or https://.");

  const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const company =
    body.match(/^\s*company\s*:\s*(.+)$/im)?.[1] ?? body.match(/^\s*(.{1,80}?) is hiring\b/im)?.[1] ?? "Unknown";
  const location = body.match(/^\s*location\s*:\s*(.+)$/im)?.[1].trim() ?? "";
  return {
    source: "paste",
    externalId: createHash("sha1").update(link || body).digest("hex").slice(0, 16),
    title: lines[0].slice(0, 150),
    company: company.trim().slice(0, 150),
    location,
    remote: /\bremote\b/i.test(body),
    url: link,
    description: body,
    postedAt: null,
    applyEmail: extractEmail(body),
  };
}
