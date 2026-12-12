import type { Source } from "../types";
import { arbeitnow } from "./arbeitnow";
import { ashby } from "./ashby";
import { greenhouse } from "./greenhouse";
import { jsearch } from "./jsearch";
import { lever } from "./lever";
import { remotive } from "./remotive";

// maxRunsPerDay (counted from source_runs in the last 24h):
// - Remotive asks for <= 4 requests/day; one run = 3 requests.
// - JSearch free plan = 200 requests/month; one run = 2 requests -> 3 runs/day ~= 180/month.
// - Company boards have no published limits; keep polite.
export const SOURCES: { source: Source; maxRunsPerDay?: number }[] = [
  { source: remotive, maxRunsPerDay: 1 },
  { source: arbeitnow, maxRunsPerDay: 24 },
  { source: jsearch, maxRunsPerDay: 3 },
  { source: greenhouse, maxRunsPerDay: 6 },
  { source: lever, maxRunsPerDay: 6 },
  { source: ashby, maxRunsPerDay: 6 },
];
