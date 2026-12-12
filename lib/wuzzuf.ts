// Reads "Experience Needed" from a Wuzzuf job page (user decision 2026-12-13). Wuzzuf's terms allow personal,
// non-commercial, informational use and its robots.txt allows /jobs/p/ pages, so this stays small: only jobs
// that already passed the rules, a few pages per fetch, never stored or republished.

const JOB_URL = /^https:\/\/wuzzuf\.net\/jobs\/p\/[a-z0-9][\w-]*$/i;
const TIMEOUT_MS = 10_000;
const USER_AGENT = "job-hunt-personal/1.0 (single-user job tracker)";

// Only Wuzzuf job pages qualify (query strings and other hosts are dropped).
export function wuzzufJobUrl(link: unknown): string | undefined {
  if (typeof link !== "string") return undefined;
  const url = link.split(/[?#]/)[0];
  return JOB_URL.test(url) ? url : undefined;
}

// The page embeds its state as JSON; the first workExperienceYears belongs to the page's own job (related jobs
// come after it). Returns the years the job asks for: the top of the range, or the minimum if there is no top
// (same rule as requiredYears in lib/match.ts). ponytail: depends on Wuzzuf's page shape; returns null if it changes.
export function parseWuzzufYears(html: string): number | null {
  const m = html.match(/"workExperienceYears":\{"min":(\d{1,2}|null),"max":(\d{1,2}|null)\}/);
  if (!m) return null;
  const [min, max] = [m[1], m[2]].map((v) => (v === "null" ? null : Number(v)));
  return max ?? min;
}

export async function wuzzufYears(url: string): Promise<number | null> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from wuzzuf.net`);
  return parseWuzzufYears(await res.text());
}
