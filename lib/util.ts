const TIMEOUT_MS = 10_000;

export async function fetchJson<T = unknown>(url: string, init?: RequestInit, timeoutMs = TIMEOUT_MS): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return (await res.json()) as T;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntity(match: string, body: string): string {
  if (body[0] !== "#") return ENTITIES[body.toLowerCase()] ?? match;
  const code = body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : Number(body.slice(1));
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
}

// Untrusted HTML -> plain text. Tags are stripped before entities are decoded, so decoded "<" stays text.
// Double-encoded HTML (e.g. Greenhouse `content`): call htmlToText(htmlToText(x)).
export function htmlToText(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, decodeEntity)
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Sources (e.g. JSearch) send short fields with HTML codes like "&#8211;": decode them like descriptions.
export const cleanJob = <T extends { title: string; company: string; location: string }>(j: T): T => ({
  ...j, title: htmlToText(j.title), company: htmlToText(j.company), location: htmlToText(j.location),
});

export const extractEmail =(text: string): string | undefined =>
  text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0];
