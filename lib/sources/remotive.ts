import type { Job, Source } from "../types";
import { extractEmail, fetchJson, htmlToText } from "../util";

// Terms: max ~4 requests/day, link to the Remotive URL and credit Remotive (UI).
// The free API returns ~12 jobs per request (12 total unfiltered), so query per category:
// 3 requests per run, 1 run/day (lib/sources/index.ts).
const URL_ = "https://remotive.com/api/remote-jobs";
const CATEGORIES = ["software-development", "information-technology", "devops"];

type Raw = {
  id?: number; url?: string; title?: string; company_name?: string; category?: string; job_type?: string;
  publication_date?: string; candidate_required_location?: string; salary?: string; description?: string;
};

export function mapRemotiveJob(r: Raw): Job | null {
  if (!r.id || !r.url || !r.title || !r.company_name || !r.description) return null;
  const description = htmlToText(r.description);
  const posted = r.publication_date ? new Date(r.publication_date) : null;
  return {
    source: "remotive",
    externalId: String(r.id),
    title: r.title,
    company: r.company_name,
    location: r.candidate_required_location ?? "",
    remote: true,
    url: r.url,
    description,
    postedAt: posted && !isNaN(posted.getTime()) ? posted : null,
    salary: r.salary || undefined,
    jobType: r.job_type || undefined,
    applyEmail: extractEmail(description),
  };
}

export const remotive: Source = {
  name: "remotive",
  async fetch() {
    const raw: Raw[] = [];
    for (const category of CATEGORIES) {
      const data = await fetchJson<{ jobs?: Raw[] }>(`${URL_}?category=${category}`);
      if (!Array.isArray(data.jobs)) throw new Error("remotive: unexpected response shape");
      raw.push(...data.jobs);
    }
    const jobs = raw.map(mapRemotiveJob);
    const skipped = jobs.filter((j) => !j).length;
    if (skipped) console.error(JSON.stringify({ source: "remotive", skipped }));
    return jobs.filter((j): j is Job => j !== null);
  },
};
