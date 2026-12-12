import type { Job, Source } from "../types";
import { extractEmail, fetchJson } from "../util";
import { isHttp, toDate } from "./greenhouse";

// JSearch (RapidAPI). Free plan: 200 requests/MONTH, 1 page (<= 10 jobs) = 1 request; this fetch uses exactly 2.
const BASE = "https://jsearch.p.rapidapi.com/search";
const COMMON = { num_pages: "1", date_posted: "month", employment_types: "FULLTIME,CONTRACTOR" };

// Live tests 2026-12-12: "A OR B OR C" queries return far fewer jobs (2 vs 10), and
// job_requirements=under_3_years_experience returns 0 for Egypt — so rotate one title per run and
// leave experience to lib/match.ts. 🔍 job_requirements is kept for the remote query (not tested).
export const TITLES = ["software engineer", "backend developer", "full stack developer", "frontend developer", "application support engineer"];

// ponytail: rotates by the hour, so runs in different hours search different titles; a counter in
// source_runs would rotate exactly, add it if titles repeat too often.
export function queriesFor(now = new Date()): { params: Record<string, string>; fallbackLocation: string }[] {
  const title = TITLES[Math.floor(now.getTime() / 3_600_000) % TITLES.length];
  return [
    { params: { query: `${title} jobs in Cairo, Egypt`, country: "eg" }, fallbackLocation: "Egypt" },
    { params: { query: `remote ${title}`, work_from_home: "true", job_requirements: "under_3_years_experience,no_experience" }, fallbackLocation: "" },
  ];
}

type Raw = {
  job_id?: string; job_title?: string; employer_name?: string; job_employment_type?: string; job_apply_link?: string;
  job_description?: string; job_is_remote?: boolean; job_posted_at_datetime_utc?: string; job_city?: string;
  job_country?: string; job_salary_string?: string;
};

export function mapJsearchJob(r: Raw, fallbackLocation: string): Job | null {
  if (typeof r.job_id !== "string" || !r.job_id || typeof r.job_title !== "string" || !r.job_title) return null;
  if (typeof r.employer_name !== "string" || !r.employer_name || !isHttp(r.job_apply_link)) return null;
  const location = [r.job_city, r.job_country].filter((s) => typeof s === "string" && s).join(", ") || fallbackLocation;
  const description = typeof r.job_description === "string" ? r.job_description.trim() : "";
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
    const results = await Promise.all(
      queriesFor().map(async ({ params, fallbackLocation }) => {
        // fetchJson throws on any non-2xx (incl. 429 quota exhausted); its message holds only status + host.
        const res = await fetchJson<{ data?: { jobs?: Raw[] } }>(`${BASE}?${new URLSearchParams({ ...COMMON, ...params })}`, { headers });
        if (!Array.isArray(res.data?.jobs)) throw new Error("jsearch: unexpected response shape");
        return res.data.jobs.map((r) => mapJsearchJob(r, fallbackLocation));
      }),
    );
    const jobs = results.flat();
    const skipped = jobs.filter((j) => !j).length;
    if (skipped) console.error(JSON.stringify({ source: "jsearch", skipped }));
    return jobs.filter((j): j is Job => j !== null);
  },
};
