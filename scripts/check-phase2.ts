// Phase-2 checks: source mappers on small inline samples (no network) + paste parser. Run: npx tsx scripts/check-phase2.ts
import assert from "node:assert/strict";
import { parsePastedJob } from "../lib/paste";
import { mapAshbyJob } from "../lib/sources/ashby";
import { mapGreenhouseJob } from "../lib/sources/greenhouse";
import { mapJsearchJob } from "../lib/sources/jsearch";
import { mapLeverJob } from "../lib/sources/lever";

const co = (board: string) => ({ name: "Acme", board, id: "acme", why: "remote-worldwide" });

const gh = mapGreenhouseJob(
  {
    id: 42, title: "Backend Engineer", absolute_url: "https://job-boards.greenhouse.io/acme/jobs/42",
    location: { name: "Remote, EMEA" }, company_name: "Acme Inc", first_published: "2026-12-01T04:32:27-05:00",
    content: "&lt;p&gt;Node &amp;amp; SQL. Mail jobs@acme.io&lt;/p&gt;",
  },
  co("greenhouse"),
);
assert.equal(gh?.source, "greenhouse:acme");
assert.equal(gh?.description, "Node & SQL. Mail jobs@acme.io");
assert.equal(gh?.remote, true);
assert.equal(gh?.applyEmail, "jobs@acme.io");
assert.equal(gh?.postedAt?.toISOString(), "2026-12-01T09:32:27.000Z");
assert.equal(mapGreenhouseJob({ id: 1, title: "X", absolute_url: "javascript:alert(1)" }, co("greenhouse")), null);

const lv = mapLeverJob(
  {
    id: "abc", text: "Junior Developer", hostedUrl: "https://jobs.lever.co/acme/abc", workplaceType: "hybrid",
    categories: { location: "Cairo", commitment: "Full-time", allLocations: ["Cairo"] }, createdAt: 1786469891368,
    descriptionPlain: "Intro", lists: [{ text: "Requirements", content: "<li>0-2 years</li>" }], additionalPlain: "",
  },
  co("lever"),
);
assert.equal(lv?.location, "Cairo");
assert.equal(lv?.remote, false);
assert.equal(lv?.jobType, "Full-time");
assert.equal(lv?.description, "Intro\n\nRequirements\n• 0-2 years");
assert.equal(lv?.postedAt?.getTime(), 1786469891368);
assert.equal(mapLeverJob({ text: "No id", hostedUrl: "https://x.io" }, co("lever")), null);

const ab = mapAshbyJob(
  {
    id: "u1", title: "Software Engineer", jobUrl: "https://jobs.ashbyhq.com/acme/u1", location: "Cairo Office",
    secondaryLocations: [{ location: "Remote - EMEA" }], isRemote: false, descriptionPlain: " Build things ",
    publishedAt: "2026-11-30T10:00:00.000+00:00", employmentType: "FullTime",
    compensation: { scrapeableCompensationSalarySummary: "€50K - €60K" },
  },
  co("ashby"),
);
assert.equal(ab?.location, "Cairo Office; Remote - EMEA");
assert.equal(ab?.remote, true);
assert.equal(ab?.salary, "€50K - €60K");
assert.equal(ab?.description, "Build things");
assert.equal(mapAshbyJob({ id: "u2", jobUrl: "https://x.io" }, co("ashby")), null);

const js = mapJsearchJob(
  {
    job_id: "j1", job_title: "Software Engineer", employer_name: "شركة", job_apply_link: "https://wuzzuf.net/jobs/p/1",
    job_description: "Send CV to hr@shrka.com", job_is_remote: false, job_city: null as unknown as string, job_country: "EG",
    job_posted_at_datetime_utc: null as unknown as string,
  },
  "Egypt",
);
assert.equal(js?.location, "EG");
assert.equal(js?.postedAt, null);
assert.equal(js?.applyEmail, "hr@shrka.com");
assert.equal(mapJsearchJob({ job_id: "j2", job_title: "X", employer_name: "Y", job_apply_link: "https://a.io" }, "Egypt")?.location, "Egypt");
const withQuals = mapJsearchJob({ job_id: "j4", job_title: "X", employer_name: "Y", job_apply_link: "https://a.io", job_description: "Body", job_highlights: { Qualifications: ["3+ years of Go", 7] } }, "Egypt");
assert.equal(withQuals?.description, "Body\n\nQualifications:\n• 3+ years of Go"); // non-strings ignored
assert.equal(mapJsearchJob({ job_id: "j3", job_title: "X", employer_name: "Y" }, ""), null);

const p = parsePastedJob("\n  Junior Backend Engineer\nCompany: Acme\nLocation: Cairo\nFully remote. Email careers@acme.io\n", "https://acme.io/j/1");
assert.equal(p.title, "Junior Backend Engineer");
assert.equal(p.company, "Acme");
assert.equal(p.location, "Cairo");
assert.equal(p.remote, true);
assert.equal(p.applyEmail, "careers@acme.io");
assert.equal(p.externalId.length, 16);
assert.equal(parsePastedJob("Dev role\nBeta Labs is hiring a dev").company, "Beta Labs");
assert.throws(() => parsePastedJob("   "), /Paste the job text/);
assert.throws(() => parsePastedJob("x".repeat(20_001)), /too long/);
assert.throws(() => parsePastedJob("Dev", "javascript:alert(1)"), /http/);

console.log("check-phase2: all passed");
