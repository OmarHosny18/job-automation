import type { Job, Source } from "../types";
import { extractEmail, fetchJson, htmlToText } from "../util";
import { type Company, isHttp, pollBoards, toDate } from "./greenhouse";

// Docs: https://github.com/lever/postings-api (GET /v0/postings/SITE?mode=json). Global instance only.
type Raw = {
  id?: string; text?: string; hostedUrl?: string; workplaceType?: string; createdAt?: number;
  categories?: { location?: string; commitment?: string; allLocations?: string[] };
  descriptionPlain?: string; lists?: { text?: string; content?: string }[]; additionalPlain?: string;
  salaryRange?: { currency?: string; interval?: string; min?: number; max?: number };
};

export function mapLeverJob(r: Raw, c: Company): Job | null {
  if (typeof r.id !== "string" || !r.id || typeof r.text !== "string" || !r.text || !isHttp(r.hostedUrl)) return null;
  const all = Array.isArray(r.categories?.allLocations) ? r.categories.allLocations.filter((l) => typeof l === "string") : [];
  const location = all.length ? all.join("; ") : typeof r.categories?.location === "string" ? r.categories.location : "";
  const lists = Array.isArray(r.lists)
    ? r.lists.map((l) => `${l.text ?? ""}\n${typeof l.content === "string" ? htmlToText(l.content) : ""}`)
    : [];
  const description = [r.descriptionPlain, ...lists, r.additionalPlain]
    .filter((s) => typeof s === "string" && s.trim())
    .join("\n\n")
    .trim();
  const s = r.salaryRange;
  return {
    source: `lever:${c.id}`,
    externalId: r.id,
    title: r.text,
    company: c.name,
    location,
    remote: r.workplaceType === "remote" || /remote/i.test(location),
    url: r.hostedUrl,
    description,
    postedAt: toDate(r.createdAt), // undocumented; live data is epoch ms
    salary: s?.min && s.max ? `${s.min}-${s.max} ${s.currency ?? ""} ${s.interval ?? ""}`.trim() : undefined,
    jobType: typeof r.categories?.commitment === "string" ? r.categories.commitment : undefined,
    applyEmail: extractEmail(description),
  };
}

export const lever: Source = {
  name: "lever",
  fetch: () =>
    pollBoards("lever", async (c) => {
      const data = await fetchJson<Raw[]>(`https://api.lever.co/v0/postings/${encodeURIComponent(c.id)}?mode=json`);
      if (!Array.isArray(data)) throw new Error("unexpected response shape");
      return data.map((r) => mapLeverJob(r, c));
    }),
};
