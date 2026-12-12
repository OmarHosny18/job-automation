import { createHash } from "node:crypto";
import type { Job } from "./types";

// Rules agreed with the user (docs/PROGRESS.md "Decisions"). Tunables (skills, extra title words,
// max years, max age) come from Settings via compileRules(); the rest are fixed here.
const SENIOR_TITLE = /\b(senior|sr|lead|staff|principal|manager|director|head of|architect|intern|internship)\b/i;
const BAD_JOB_TYPE = /part[\s_-]?time|teilzeit|\bintern(ship)?\b|praktikum|werkstudent|working student|\bstudent\b|executive|director|teamleitung|geschäftsleitung|mid-senior/i;

// Title is a helper, not the decider (user decision 2026-12-12): relevant title = +3;
// clearly unrelated title is dropped only when the description matches none of the skills.
const RELEVANT_TITLE = /\b(software|back[- ]?end|full[- ]?stack|front[- ]?end|web|react|next\.?js|node(\.?js)?|python|django|go(lang)?|javascript|typescript)\s+(engineer|developer|programmer)\b|\b(software engineer|developer|programmer)\b|\b(application|technical|it|systems?|production)\s+support\b|\bsupport engineer\b/i;
const UNRELATED_TITLE = /\b(sales|account (executive|manager)|marketing|designer|recruit(er|ing)|talent|legal|counsel|lawyer|attorney|human resources|hr|finance|accountant|psychiatrist|nurse|physician|doctor|teacher|copywriter|content|seo|customer success|business development|fellow)\b/i;

const JUNIOR =/\b(junior|jr|entry[- ]level|freshers?|fresh grad(uate)?s?|new grads?|recent grad(uate)?s?|graduate program(me)?|trainee|early[- ]career|no experience)\b|حديثي التخرج/i;

const WORD_NUM: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };
const YEARS_EN = /(\d{1,2})\s*\+?\s*(?:(?:-|–|—|to)\s*(\d{1,2})\s*\+?\s*)?(?:years?|yrs?)\b/g;
const YEARS_AR = /(\d{1,2})\s*\+?\s*(?:-\s*(\d{1,2})\s*)?(?:سنوات|سنة|سنين)/g;
const EXPERIENCE_CTX = /experience|exp\b|background|professional|industry|خبرة/;
const NICE_TO_HAVE = /\b(a plus|bonus|preferred|nice[- ]to[- ]have|advantage|ideally)\b/;

// Years a job asks for (user decisions 2026-12-12): a range counts by its TOP ("2–4 years" = 4),
// a single number as-is ("2+ years" = 2); with several mentions the LARGEST counts, ignoring
// mentions on a line marked nice-to-have. Only mentions near an experience word count.
export function requiredYears(text: string): number | null {
  const t = text.toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (w) => WORD_NUM[w]);
  let max: number | null = null;
  for (const re of [YEARS_EN, YEARS_AR]) {
    for (const m of t.matchAll(re)) {
      const n = Number(m[2] ?? m[1]);
      const ctx = t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 60);
      const end = t.indexOf("\n", m.index);
      const line = t.slice(t.lastIndexOf("\n", m.index) + 1, end === -1 ? undefined : end);
      if (n <= 20 && EXPERIENCE_CTX.test(ctx) && !NICE_TO_HAVE.test(line)) max = Math.max(max ?? 0, n);
    }
  }
  return max;
}

const FOREIGN = "german|french|dutch|spanish|italian|portuguese|polish|swedish|danish|norwegian|finnish|japanese|chinese|mandarin|korean|turkish|hebrew|russian";
const LANG_REQUIRED = new RegExp(
  `\\b(?:fluent|fluency in|native|business[- ]level|proficient|proficiency in|excellent|very good|strong)\\s+(?:command of\\s+|knowledge of\\s+|written and spoken\\s+)?(?:${FOREIGN})\\b` +
    `|\\b(?:${FOREIGN})\\s*[(:-]?\\s*(?:c1|c2|b2|native|fluent|mandatory|required)\\b` +
    `|deutschkenntnisse|fließend(?:es)? deutsch`,
  "i",
);
const STOPWORDS: Record<string, Set<string>> = {
  en: new Set(["and", "the", "we", "for", "with", "you", "is", "on", "to", "of", "your", "our", "are"]),
  de: new Set(["und", "der", "das", "wir", "für", "mit", "sie", "ist", "bei", "auf", "eine", "zu", "von", "ihre", "unsere", "dich"]),
  fr: new Set(["et", "le", "la", "les", "nous", "vous", "pour", "avec", "une", "est", "dans", "votre", "nos"]),
};
function writtenInForeignLanguage(text: string): boolean {
  const counts: Record<string, number> = { en: 0, de: 0, fr: 0 };
  for (const w of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    for (const lang in STOPWORDS) if (STOPWORDS[lang].has(w)) counts[lang]++;
  }
  return ["de", "fr"].some((l) => counts[l] > 10 && counts[l] > counts.en);
}

const EGYPT = /egypt|cairo|giza|alexandria|new capital|smart village|6th of october|maadi|nasr city|heliopolis|مصر|القاهرة|الجيزة/i;
const REMOTE_OK = /worldwide|anywhere|global|international|emea|mena|middle east|africa|any location|all locations/i;
const REGIONS = "us|u\\.s\\.?|usa|united states|america|canada|uk|u\\.k\\.|united kingdom|eu|europe|european union|germany|latam|latin america|apac|australia|india";
const REGION_LOCK = new RegExp(
  `\\b(?:${REGIONS})[- ](?:only|based only)\\b` +
    `|\\bmust (?:be )?(?:based|located|resid(?:e|ing)|living) in (?:the )?(?:${REGIONS})\\b` +
    `|\\b(?:authori[sz]ed|eligible|eligibility|right) to work in (?:the )?(?:${REGIONS})\\b` +
    `|\\bonly (?:open to |accepting )?(?:candidates|applicants|residents) (?:based |located )?in (?:the )?(?:${REGIONS})\\b` +
    `|\\b(?:${REGIONS}) (?:citizens?|residents?) only\\b`,
  "i",
);

export const SKILLS: [string, RegExp][] = [
  ["Go", /\bgolang\b|\bgo (?:developer|engineer|backend)\b|[(,/]\s*go\s*[),/]/i],
  ["Node.js", /\bnode(?:\.?js)?\b/i],
  ["Express", /\bexpress\.?js\b/i],
  ["Django", /\bdjango\b/i],
  ["Python", /\bpython\b/i],
  ["TypeScript", /\btypescript\b/i],
  ["JavaScript", /\bjavascript\b/i],
  ["Java", /\bjava\b/i],
  ["C++", /c\+\+/i],
  ["SQL", /\bsql\b/i],
  ["PostgreSQL", /\bpostgres(?:ql)?\b/i],
  ["MongoDB", /\bmongo(?:db)?\b/i],
  ["MySQL", /\bmysql\b/i],
  ["React", /\breact(?:\.?js)?\b(?! native)/i],
  ["Next.js", /\bnext\.?js\b/i],
  ["Flutter", /\bflutter\b/i],
  ["Docker", /\bdocker\b/i],
  ["AWS", /\baws\b|amazon web services/i],
  ["REST APIs", /\brestful\b|\brest apis?\b/i],
  ["CI/CD", /\bci\s*\/\s*cd\b|github actions/i],
  ["Linux", /\blinux\b/i],
  ["WebSockets", /\bweb ?sockets?\b/i],
  ["Stripe", /\bstripe\b/i],
];

// User-tunable part of the rules (edited on /settings, stored by lib/settings.ts).
export type RulesInput = { skills: string[]; extraTitleExclusions: string[]; maxYears: number; maxAgeDays: number };
export type Rules = { skills: [string, RegExp][]; titleExclusions: RegExp | null; maxYears: number; maxAgeDays: number };

export const DEFAULT_RULES_INPUT: RulesInput = { skills: SKILLS.map(([name]) => name), extraTitleExclusions: [], maxYears: 2, maxAgeDays: 30 };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordSource = (w: string) => `(?<![\\p{L}\\p{N}])${escapeRe(w)}(?![\\p{L}\\p{N}])`; // works for "C#", ".NET"

// Built-in skill names keep their tuned regex; any other name matches as a whole word.
export function compileRules(r: RulesInput): Rules {
  const builtIn = new Map(SKILLS.map(([name, re]) => [name.toLowerCase(), re]));
  return {
    skills: r.skills.map((name) => [name, builtIn.get(name.toLowerCase()) ?? new RegExp(wordSource(name), "iu")]),
    titleExclusions: r.extraTitleExclusions.length ? new RegExp(r.extraTitleExclusions.map(wordSource).join("|"), "iu") : null,
    maxYears: r.maxYears,
    maxAgeDays: r.maxAgeDays,
  };
}

export const DEFAULT_RULES = compileRules(DEFAULT_RULES_INPUT);

export type Verdict =
  | { keep: false; reason: string }
  | { keep: true; score: number; skills: string[]; years: number | null };

export function evaluate(job: Job, { rules = DEFAULT_RULES, now = new Date() }: { rules?: Rules; now?: Date } = {}): Verdict {
  const text = `${job.title}\n${job.description}`;
  if (job.postedAt && now.getTime() - job.postedAt.getTime() > rules.maxAgeDays * 86_400_000) return { keep: false, reason: `older than ${rules.maxAgeDays} days` };
  if (SENIOR_TITLE.test(job.title)) return { keep: false, reason: "senior/manager/intern title" };
  if (rules.titleExclusions?.test(job.title)) return { keep: false, reason: "title has an excluded word" };
  if (job.jobType && BAD_JOB_TYPE.test(job.jobType)) return { keep: false, reason: `job type: ${job.jobType}` };

  const years = requiredYears(job.description);
  if (years !== null && years > rules.maxYears) return { keep: false, reason: `asks for ${years} years` };
  if (LANG_REQUIRED.test(text) || writtenInForeignLanguage(job.description)) return { keep: false, reason: "foreign language required" };

  const inEgypt = EGYPT.test(`${job.location} ${job.title}`);
  if (!inEgypt) {
    const remote = job.remote || /remote/i.test(`${job.location} ${job.title}`);
    if (!remote) return { keep: false, reason: "onsite outside Egypt" };
    const loc = job.location.replace(/remote|[()\-–,/|]/gi, " ").trim();
    if (loc && !REMOTE_OK.test(loc)) return { keep: false, reason: `remote limited to ${job.location}` };
    if (REGION_LOCK.test(text)) return { keep: false, reason: "region-locked remote" };
  }

  const scored = scoreJob(job, rules, years);
  if (scored.skills.length === 0 && UNRELATED_TITLE.test(job.title)) return { keep: false, reason: "unrelated title, no matching skills" };
  return { keep: true, ...scored };
}

// Score only (no filtering) — also used for jobs the user pastes in themselves and for re-scoring.
export function scoreJob(job: Pick<Job, "title" | "description">, rules = DEFAULT_RULES, years = requiredYears(job.description)) {
  const text = `${job.title}\n${job.description}`;
  const skills = rules.skills.filter(([, re]) => re.test(text)).map(([name]) => name);
  const score = skills.length + (RELEVANT_TITLE.test(job.title) ? 3 : 0) + (JUNIOR.test(text) ? 3 : 0) + (years === null ? -2 : 0);
  return { score, skills, years };
}

export function dedupeHash(job: Pick<Job, "company" | "title">): string {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return createHash("sha1").update(`${norm(job.company)}|${norm(job.title)}`).digest("hex");
}
