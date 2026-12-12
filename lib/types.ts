// Shared contract: every job source returns Job[]. Matching, storage and UI depend only on this.
export type Job = {
  source: string; // e.g. "remotive", "greenhouse:acme", "jsearch", "paste"
  externalId: string; // stable id within the source (dedupe key with `source`)
  title: string;
  company: string;
  location: string; // free text; "" when unknown
  remote: boolean;
  url: string; // listing or apply URL (http/https)
  description: string; // PLAIN TEXT — run HTML through htmlToText() in lib/util.ts
  postedAt: Date | null; // null = unknown; storage falls back to fetch time
  salary?: string;
  jobType?: string; // raw value from the source, e.g. "full_time", "FULLTIME", "Contract"
  applyEmail?: string; // only if the source gives one or it is found in the description
  detailsUrl?: string; // a Wuzzuf job page with structured details (experience years), read by lib/wuzzuf.ts
};

export type Source = {
  name: string;
  fetch: () => Promise<Job[]>; // throw on source-level failure; skip (and log) bad records
};
