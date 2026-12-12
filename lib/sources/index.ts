import type { Source } from "../types";
import { ashby } from "./ashby";
import { jsearch } from "./jsearch";
import { lever } from "./lever";

// Egypt only (user decision 2026-12-12): Remotive and Arbeitnow were removed, and data/companies.json keeps only
// companies with an Egypt office (none of them use Greenhouse, so it isn't registered; greenhouse.ts still holds
// the shared pollBoards helper). Add a source back here if it starts listing Egypt jobs.
// maxRunsPerDay (counted from source_runs in the last 24h):
// - JSearch free plan = 200 requests/month; one run = 2 requests -> 3 runs/day ~= 180/month.
// - Company boards have no published limits; keep polite.
export const SOURCES: { source: Source; maxRunsPerDay?: number }[] = [
  { source: jsearch, maxRunsPerDay: 3 },
  { source: lever, maxRunsPerDay: 6 },
  { source: ashby, maxRunsPerDay: 6 },
];
