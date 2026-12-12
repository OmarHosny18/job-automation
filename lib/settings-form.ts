import type { Settings } from "./settings";

// Pure validation for the /settings forms (no DB import, so scripts/check.ts can test it).
type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const list = (raw: FormDataEntryValue | null, max: number) =>
  [...new Set(String(raw ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean))].slice(0, max);

function int(raw: FormDataEntryValue | null, label: string, min: number, max: number): number | string {
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : `${label} must be a whole number from ${min} to ${max}.`;
}

export function parseRules(form: FormData): Result<Settings["rules"]> {
  const skills = list(form.get("skills"), 60);
  const extraTitleExclusions = list(form.get("extraTitleExclusions"), 40);
  if (skills.length === 0) return { ok: false, error: "Add at least one skill." };
  if ([...skills, ...extraTitleExclusions].some((s) => s.length > 40)) return { ok: false, error: "Each skill or word must be 40 characters or less." };
  const maxYears = int(form.get("maxYears"), "Max years", 0, 10);
  const maxAgeDays = int(form.get("maxAgeDays"), "Max job age", 1, 90);
  const minScore = int(form.get("minScore"), "Minimum score", -5, 30);
  for (const v of [maxYears, maxAgeDays, minScore]) if (typeof v === "string") return { ok: false, error: v };
  return { ok: true, value: { skills, extraTitleExclusions, maxYears: maxYears as number, maxAgeDays: maxAgeDays as number, minScore: minScore as number } };
}

export function parseFollowup(form: FormData): Result<Settings["followup"]> {
  const days = int(form.get("days"), "Follow-up days", 1, 60);
  return typeof days === "string" ? { ok: false, error: days } : { ok: true, value: { days } };
}

const URL_FIELDS = ["portfolio", "github", "linkedin"] as const;

export function parseProfile(form: FormData): Result<Settings["profile"]> {
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const profile = { name: get("name"), email: get("email"), phone: get("phone"), portfolio: get("portfolio"), github: get("github"), linkedin: get("linkedin") };
  if (profile.name.length > 100) return { ok: false, error: "Name must be 100 characters or less." };
  if (profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) return { ok: false, error: "Email doesn't look valid." };
  if (profile.phone && !/^[+\d][\d\s()-]{5,24}$/.test(profile.phone)) return { ok: false, error: "Phone can contain digits, spaces, +, - and brackets only." };
  for (const k of URL_FIELDS) {
    if (profile[k] && (!/^https?:\/\/\S+$/i.test(profile[k]) || profile[k].length > 300)) return { ok: false, error: `${k[0].toUpperCase()}${k.slice(1)} must be a full link starting with https://.` };
  }
  return { ok: true, value: profile };
}
