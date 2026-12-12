import type { Job, Source } from "../types";
import { extractEmail, fetchJson } from "../util";
import { type Company, isHttp, pollBoards, toDate } from "./greenhouse";

// Docs: https://developers.ashbyhq.com/docs/public-job-posting-api
type Raw = {
  id?: string; title?: string; jobUrl?: string; location?: string; secondaryLocations?: { location?: string }[];
  isListed?: boolean; isRemote?: boolean; descriptionPlain?: string; publishedAt?: string; employmentType?: string;
  compensation?: { scrapeableCompensationSalarySummary?: string; compensationTierSummary?: string };
};

export function mapAshbyJob(r: Raw, c: Company): Job | null {
  if (typeof r.id !== "string" || !r.id || typeof r.title !== "string" || !r.title || !isHttp(r.jobUrl)) return null;
  const location = [r.location, ...(Array.isArray(r.secondaryLocations) ? r.secondaryLocations.map((s) => s.location) : [])]
    .filter((l) => typeof l === "string" && l)
    .join("; ");
  const description = typeof r.descriptionPlain === "string" ? r.descriptionPlain.trim() : "";
  const salary = r.compensation?.scrapeableCompensationSalarySummary || r.compensation?.compensationTierSummary;
  return {
    source: `ashby:${c.id}`,
    externalId: r.id,
    title: r.title,
    company: c.name,
    location,
    remote: r.isRemote === true || /remote/i.test(location), // Ashby: isRemote is also true for Hybrid
    url: r.jobUrl,
    description,
    postedAt: toDate(r.publishedAt),
    salary: typeof salary === "string" && salary ? salary : undefined,
    jobType: typeof r.employmentType === "string" ? r.employmentType : undefined,
    applyEmail: extractEmail(description),
  };
}

export const ashby: Source = {
  name: "ashby",
  fetch: () =>
    pollBoards("ashby", async (c) => {
      const data = await fetchJson<{ jobs?: Raw[] }>(
        `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(c.id)}?includeCompensation=true`,
      );
      if (!Array.isArray(data.jobs)) throw new Error("unexpected response shape");
      return data.jobs.filter((r) => r.isListed !== false).map((r) => mapAshbyJob(r, c));
    }),
};
