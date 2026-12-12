import companies from "../../data/companies.json";
import type { Job, Source } from "../types";
import { extractEmail, fetchJson, htmlToText } from "../util";

// Docs: https://docs.greenhouse.io/job-board.html (List Jobs). No auth for GET.
export type Company = { name: string; board: string; id: string; why: string };

// Shared by the Greenhouse/Lever/Ashby adapters: polls every company on one board, 5 at a time.
// One company failing logs one line and the rest continue.
export async function pollBoards(board: string, fetchCompany: (c: Company) => Promise<(Job | null)[]>): Promise<Job[]> {
  const queue = (companies as Company[]).filter((c) => c.board === board);
  const out: Job[] = [];
  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      try {
        const jobs = await fetchCompany(c);
        const skipped = jobs.filter((j) => !j).length;
        if (skipped) console.error(JSON.stringify({ source: `${board}:${c.id}`, skipped }));
        out.push(...jobs.filter((j): j is Job => j !== null));
      } catch (e) {
        console.error(JSON.stringify({ source: `${board}:${c.id}`, error: (e as Error).message }));
      }
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  return out;
}

export const toDate = (v: unknown): Date | null => {
  const d = typeof v === "string" || typeof v === "number" ? new Date(v) : null;
  return d && !isNaN(d.getTime()) ? d : null;
};

export const isHttp = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u);

type Raw = {
  id?: number; title?: string; absolute_url?: string; location?: { name?: string }; content?: string;
  company_name?: string; first_published?: string; updated_at?: string;
};

export function mapGreenhouseJob(r: Raw, c: Company): Job | null {
  if (!r.id || typeof r.title !== "string" || !r.title || !isHttp(r.absolute_url)) return null;
  const location = typeof r.location?.name === "string" ? r.location.name : "";
  const description = typeof r.content === "string" ? htmlToText(htmlToText(r.content)) : ""; // content is double-encoded
  return {
    source: `greenhouse:${c.id}`,
    externalId: String(r.id),
    title: r.title,
    company: r.company_name || c.name,
    location,
    remote: /remote/i.test(location),
    url: r.absolute_url,
    description,
    postedAt: toDate(r.first_published) ?? toDate(r.updated_at),
    applyEmail: extractEmail(description),
  };
}

export const greenhouse: Source = {
  name: "greenhouse",
  fetch: () =>
    pollBoards("greenhouse", async (c) => {
      const data = await fetchJson<{ jobs?: Raw[] }>(
        `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(c.id)}/jobs?content=true`,
      );
      if (!Array.isArray(data.jobs)) throw new Error("unexpected response shape");
      return data.jobs.map((r) => mapGreenhouseJob(r, c));
    }),
};
