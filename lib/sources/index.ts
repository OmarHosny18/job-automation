import type { Source } from "../types";
import { ashby } from "./ashby";
import { jsearch, PAGES } from "./jsearch";
import { lever } from "./lever";

// Egypt only (user decision 2026-12-12): Remotive and Arbeitnow were removed, and data/companies.json keeps only
// companies with an Egypt office (none of them use Greenhouse, so it isn't registered; greenhouse.ts still holds
// the shared pollBoards helper). Add a source back here if it starts listing Egypt jobs.
//
// limit = at most `runs` fetches in any rolling `days` window (counted from source_runs). `requestsPerRun`
// makes the UI count API requests instead of fetches.
// - JSearch: monthly budget shown as requests out of 200 (user decisions 2026-12-13). Free plan = 200
//   requests/month, one run = 4 requests (2 searches x 2 pages) -> 50 runs / 30 days. Spend it on any day you like.
//   ponytail: counts only the app's own runs in a rolling 30 days, not RapidAPI's billing month or manual
//   tests; read the x-ratelimit-requests-remaining header if they drift apart (RapidAPI hard-stops at 200).
// - Company boards have no published limits; keep polite.
// enabled: a source that can't run (no API key) is skipped and not logged, so it doesn't use up its limit.
export type SourceEntry = {
  source: Source;
  limit?: { runs: number; days: number; requestsPerRun?: number };
  enabled?: () => boolean;
};

export const SOURCES: SourceEntry[] = [
  { source: jsearch, limit: { runs: 200 / (2 * PAGES), days: 30, requestsPerRun: 2 * PAGES }, enabled: () => Boolean(process.env.JSEARCH_API_KEY) },
  { source: lever, limit: { runs: 6, days: 1 } },
  { source: ashby, limit: { runs: 6, days: 1 } },
];
