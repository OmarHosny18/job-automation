import type { Job, Source } from "../types";
import { extractEmail, fetchJson, htmlToText } from "../util";

const URL_ = "https://www.arbeitnow.com/api/job-board-api";
const MAX_PAGES = 3; // ponytail: 300 jobs/page, newest first; raise if useful jobs are missed

type Raw = {
  slug?: string; company_name?: string; title?: string; description?: string; remote?: boolean;
  url?: string; job_types?: string[]; location?: string; created_at?: number;
};
type Page = { data?: Raw[]; links?: { next?: string | null } };

export function mapArbeitnowJob(r: Raw): Job | null {
  if (!r.slug || !r.url || !r.title || !r.company_name || !r.description) return null;
  const description = htmlToText(r.description);
  return {
    source: "arbeitnow",
    externalId: r.slug,
    title: r.title,
    company: r.company_name,
    location: r.location ?? "",
    remote: r.remote === true,
    url: r.url,
    description,
    postedAt: typeof r.created_at === "number" ? new Date(r.created_at * 1000) : null,
    jobType: r.job_types?.join(", ") || undefined,
    applyEmail: extractEmail(description),
  };
}

export const arbeitnow: Source = {
  name: "arbeitnow",
  async fetch() {
    const out: Job[] = [];
    let skipped = 0;
    let next: string | null | undefined = URL_;
    for (let page = 0; next && page < MAX_PAGES; page++) {
      if (!next.startsWith(URL_)) throw new Error("arbeitnow: unexpected next-page URL");
      const data: Page = await fetchJson<Page>(next);
      if (!Array.isArray(data.data)) throw new Error("arbeitnow: unexpected response shape");
      for (const r of data.data) {
        const job = mapArbeitnowJob(r);
        if (job) out.push(job);
        else skipped++;
      }
      next = data.links?.next;
    }
    if (skipped) console.error(JSON.stringify({ source: "arbeitnow", skipped }));
    return out;
  },
};
