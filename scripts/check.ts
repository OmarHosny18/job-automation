// Phase-1 self-check: `npm run check`. Fails loudly if a matching rule breaks.
import assert from "node:assert/strict";
import { compileRules, DEFAULT_RULES_INPUT, dedupeHash, evaluate, requiredYears } from "../lib/match";
import { parseProfile, parseRules } from "../lib/settings-form";
import { mapArbeitnowJob } from "../lib/sources/arbeitnow";
import { mapRemotiveJob } from "../lib/sources/remotive";
import type { Job } from "../lib/types";
import { extractEmail, htmlToText } from "../lib/util";

const now = new Date("2026-12-12T00:00:00Z");
const job = (over: Partial<Job>): Job => ({
  source: "test", externalId: "1", title: "Software Engineer", company: "Acme", location: "Worldwide",
  remote: true, url: "https://example.com/job", description: "We use Node.js and PostgreSQL.", postedAt: now, ...over,
});
const reason = (j: Job) => { const v = evaluate(j, { now }); return v.keep ? "keep" : v.reason; };

// experience
assert.equal(requiredYears("3+ years of experience with Go"), 3);
assert.equal(requiredYears("0-2 years experience"), 2); // range counts by its top
assert.equal(requiredYears("2–4 years of hands-on experience in DevOps"), 4);
assert.equal(requiredYears("Minimum two years of professional experience"), 2);
assert.equal(requiredYears("خبرة 3 سنوات"), 3);
assert.equal(requiredYears("Founded 15 years ago in Berlin"), null);
assert.equal(requiredYears("1+ yrs experience in Python\n3+ yrs experience in DevOps"), 3); // largest mention
assert.equal(requiredYears("0-1 years of experience\n3+ years of AWS experience is a plus"), 1); // nice-to-have skipped
assert.equal(reason(job({ description: "3-5 years of experience in Node.js" })), "asks for 5 years");
assert.equal(reason(job({ description: "2–4 years of hands-on experience in DevOps" })), "asks for 4 years");
assert.equal(reason(job({ description: "1-3 years of experience in Node.js" })), "asks for 3 years");
assert.equal(reason(job({ description: "0-2 years of experience in Node.js" })), "keep");
assert.equal(reason(job({ description: "2+ years of experience in Node.js" })), "keep");

// title, type, age
assert.equal(reason(job({ title: "Senior Backend Engineer" })), "senior/manager/intern title");
assert.equal(reason(job({ title: "Software Engineering Intern" })), "senior/manager/intern title");
assert.equal(reason(job({ title: "Engineering Manager, Rewards" })), "senior/manager/intern title");
assert.equal(reason(job({ title: "Head of Engineering" })), "senior/manager/intern title");
assert.equal(reason(job({ title: "Solutions Architect" })), "senior/manager/intern title");
assert.equal(reason(job({ jobType: "part_time" })), "job type: part_time");
assert.equal(reason(job({ postedAt: new Date("2026-10-01") })), "older than 30 days");
assert.equal(reason(job({ postedAt: null })), "keep");

// location / region / language
assert.equal(reason(job({ remote: false, location: "Berlin" })), "onsite outside Egypt");
assert.equal(reason(job({ remote: false, location: "Cairo, Egypt" })), "keep");
assert.equal(reason(job({ location: "USA" })), "remote limited to USA");
assert.equal(reason(job({ description: "Remote, US only. Node.js" })), "region-locked remote");
assert.equal(reason(job({ description: "Must be authorized to work in the United States." })), "region-locked remote");
assert.equal(reason(job({ description: "Fluent German (C1) required. Node.js" })), "foreign language required");
assert.equal(reason(job({ location: "Remote (Deutschland)" })), "remote limited to Remote (Deutschland)");

// score: skills + junior bonus, unstated years penalty
const junior = evaluate(job({ description: "Junior role, 0-1 years experience. Node.js, React, Docker." }), { now });
const unstated = evaluate(job({ description: "Node.js, React, Docker." }), { now });
assert.ok(junior.keep && unstated.keep);
assert.deepEqual(junior.skills, ["Node.js", "React", "Docker"]);
assert.equal(junior.score, 9); // 3 skills + relevant title 3 + junior 3
assert.equal(unstated.score, 4); // 3 skills + relevant title 3 − unstated 2

// title helps but doesn't decide
const s = (t: string, d = "Node.js") => { const v = evaluate(job({ title: t, description: d }), { now }); return v.keep ? v.score : v.reason; };
assert.equal(s("Backend Developer"), s("Platform Person") as number + 3);
assert.equal(s("Application Support Engineer"), s("Platform Person") as number + 3);
assert.equal(s("Product Designer", "Figma and user research"), "unrelated title, no matching skills");
assert.equal(typeof s("Product Designer", "Design system in React"), "number"); // skills save it
assert.equal(typeof s("Platform Person", "Figma only"), "number"); // neutral title is not dropped

// rules from settings
const custom = compileRules({ ...DEFAULT_RULES_INPUT, skills: ["Kubernetes", "Node.js", "C#"], extraTitleExclusions: ["PHP"], maxYears: 3 });
const withRules = (j: Job) => { const v = evaluate(j, { rules: custom, now }); return v.keep ? v : v.reason; };
assert.equal(typeof withRules(job({ description: "1-3 years of experience in Node.js" })), "object"); // maxYears 3 keeps
assert.equal(withRules(job({ title: "PHP Developer" })), "title has an excluded word");
const k = withRules(job({ description: "Kubernetes, C# and Node.js. 0-1 years experience." }));
assert.ok(typeof k === "object" && k.keep);
assert.deepEqual(k.skills, ["Kubernetes", "Node.js", "C#"]);

// settings form validation
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [key, v] of Object.entries(o)) f.set(key, v); return f; };
const okRules = parseRules(fd({ skills: "Go, Node.js\nGo", extraTitleExclusions: "", maxYears: "2", maxAgeDays: "30", minScore: "1" }));
assert.ok(okRules.ok && okRules.value.skills.join() === "Go,Node.js"); // split + dedupe
assert.equal(parseRules(fd({ skills: "", maxYears: "2", maxAgeDays: "30", minScore: "1" })).ok, false);
assert.equal(parseRules(fd({ skills: "Go", maxYears: "11", maxAgeDays: "30", minScore: "1" })).ok, false);
assert.equal(parseProfile(fd({ email: "not-an-email" })).ok, false);
assert.equal(parseProfile(fd({ github: "javascript:alert(1)" })).ok, false);
assert.equal(parseProfile(fd({ name: "A", email: "a@b.co", phone: "+20 100 000 0000", github: "https://github.com/a" })).ok, true);

// dedupe across sources
assert.equal(dedupeHash({ company: "ACME Inc.", title: "Backend Engineer" }), dedupeHash({ company: "acme inc", title: "backend  engineer" }));

// text helpers + source mapping
assert.equal(htmlToText("<p>Hello &amp; <b>welcome</b></p><p>&lt;script&gt;</p>"), "Hello & welcome\n<script>");
assert.equal(extractEmail("Send CV to hr.team@acme.co.eg."), "hr.team@acme.co.eg");
const r = mapRemotiveJob({ id: 7, url: "https://remotive.com/x", title: "Dev", company_name: "A", description: "<p>Hi</p>", publication_date: "2026-12-10T10:00:00", candidate_required_location: "Worldwide" });
assert.equal(r?.description, "Hi");
assert.equal(r?.location, "Worldwide");
assert.equal(mapRemotiveJob({ id: 8, title: "No url" }), null);
const a = mapArbeitnowJob({ slug: "s", url: "https://arbeitnow.com/s", title: "Dev", company_name: "B", description: "<p>x</p>", remote: true, job_types: ["Full Time"], location: "Berlin", created_at: 1797071458 });
assert.equal(a?.postedAt?.getTime(), 1797071458000);
assert.equal(mapArbeitnowJob({ slug: "s" }), null);

console.log("check.ts: all assertions passed");
