import type { Job, Source } from "../types";
import { extractEmail, fetchJson } from "../util";
import { wuzzufJobUrl } from "../wuzzuf";
import { isHttp, toDate } from "./greenhouse";

// JSearch (RapidAPI). Free plan: 200 requests/MONTH; each page (<= 10 jobs) costs 1 request. This fetch runs 2
// searches x PAGES pages = 4 requests, ~40 jobs (user decision 2026-12-13). Keep `requestsPerRun` in
// lib/sources/index.ts equal to 2 * PAGES.
// API v5 (2026-12-12): `/search` now returns 404 "Endpoint '/search' does not exist"; `/search-v2` has the same params and data.jobs shape.
const BASE = "https://jsearch.p.rapidapi.com/search-v2";
export const PAGES = 2;
const COMMON = { num_pages: String(PAGES), date_posted: "month", employment_types: "FULLTIME,CONTRACTOR" };
const TIMEOUT_MS = 30_000; // JSearch averages ~7 s per request (RapidAPI listing); 10 s cut requests off

// Egypt only (user decisions 2026-12-12). Live tests that day: "A OR B OR C" queries return fewer jobs
// (2 vs 10); job_requirements=under_3_years_experience returns 0 for Egypt; "… via linkedin" / "via wuzzuf"
// return 0 for Egypt. Plain Egypt queries already include Wuzzuf, LinkedIn Egypt, Tanqeeb and others,
// and date_posted/employment_types don't reduce them. So: 2 Egypt queries with different titles.
export const TITLES = ["software engineer", "backend developer", "full stack developer", "frontend developer", "application support engineer"];

// ponytail: rotates by the hour, so runs in different hours search different titles; a counter in
// source_runs would rotate exactly, add it if titles repeat too often.
export function queriesFor(now = new Date()): { params: Record<string, string>; fallbackLocation: string }[] {
  const i = Math.floor(now.getTime() / 3_600_000);
  const [cairoTitle, egyptTitle] = [TITLES[i % TITLES.length], TITLES[(i + 1) % TITLES.length]];
  return [
    { params: { query: `${cairoTitle} jobs in Cairo, Egypt`, country: "eg" }, fallbackLocation: "Cairo, Egypt" },
    { params: { query: `${egyptTitle} jobs in Egypt`, country: "eg" }, fallbackLocation: "Egypt" },
  ];
}

type Raw = {
  job_id?: string; job_title?: string; employer_name?: string; job_employment_type?: string; job_apply_link?: string;
  job_description?: string; job_is_remote?: boolean; job_posted_at_datetime_utc?: string; job_city?: string;
  job_country?: string; job_salary_string?: string; job_highlights?: { Qualifications?: unknown };
  apply_options?: { apply_link?: unknown }[];
};

export function mapJsearchJob(r: Raw, fallbackLocation: string): Job | null {
  if (typeof r.job_id !== "string" || !r.job_id || typeof r.job_title !== "string" || !r.job_title) return null;
  if (typeof r.employer_name !== "string" || !r.employer_name || !isHttp(r.job_apply_link)) return null;
  const location = [r.job_city, r.job_country].filter((s) => typeof s === "string" && s).join(", ") || fallbackLocation;
  // Qualifications sometimes hold the "3+ years" line the description lacks (empty for most Egypt jobs).
  const quals = Array.isArray(r.job_highlights?.Qualifications) ? r.job_highlights.Qualifications.filter((q) => typeof q === "string") : [];
  const text = typeof r.job_description === "string" ? r.job_description.trim() : "";
  const description = quals.length ? `${text}\n\nQualifications:\n${quals.map((q) => `• ${q}`).join("\n")}` : text;
  return {
    source: "jsearch",
    externalId: r.job_id,
    title: r.job_title,
    company: r.employer_name,
    location,
    remote: r.job_is_remote === true || /remote/i.test(location),
    url: r.job_apply_link,
    description,
    postedAt: toDate(r.job_posted_at_datetime_utc),
    salary: typeof r.job_salary_string === "string" && r.job_salary_string ? r.job_salary_string : undefined,
    jobType: typeof r.job_employment_type === "string" && r.job_employment_type ? r.job_employment_type : undefined,
    applyEmail: extractEmail(description),
    // Wuzzuf is often one of the apply options even when the main link is LinkedIn.
    detailsUrl: [r.job_apply_link, ...(Array.isArray(r.apply_options) ? r.apply_options.map((o) => o?.apply_link) : [])]
      .map(wuzzufJobUrl).find(Boolean),
  };
}

let warned = false;

export const jsearch: Source = {
  name: "jsearch",
  async fetch() {
    const key = process.env.JSEARCH_API_KEY;
    if (!key) {
      if (!warned) console.error(JSON.stringify({ source: "jsearch", skipped: "JSEARCH_API_KEY not set" }));
      warned = true;
      return [];
    }
    const headers = { "X-RapidAPI-Key": key, "X-RapidAPI-Host": "jsearch.p.rapidapi.com" };
    const results = await Promise.allSettled(
      queriesFor().map(async ({ params, fallbackLocation }) => {
        // fetchJson throws on any non-2xx (incl. 429 quota exhausted); its message holds only status + host.
        const res = await fetchJson<{ data?: { jobs?: Raw[] } }>(`${BASE}?${new URLSearchParams({ ...COMMON, ...params })}`, { headers }, TIMEOUT_MS);
        if (!Array.isArray(res.data?.jobs)) throw new Error("jsearch: unexpected response shape");
        return res.data.jobs.map((r) => mapJsearchJob(r, fallbackLocation));
      }),
    );
    // One search failing (e.g. timeout) keeps the other's jobs; the run fails only if both do.
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed.length === results.length) throw failed[0].reason;
    for (const f of failed) console.error(JSON.stringify({ source: "jsearch", searchFailed: f.reason instanceof Error ? f.reason.message : "error" }));
    const jobs = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    const skipped = jobs.filter((j) => !j).length;
    if (skipped) console.error(JSON.stringify({ source: "jsearch", skipped }));
    return jobs.filter((j): j is Job => j !== null);
  },
};
