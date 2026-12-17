// Phase-1 self-check: `npm run check`. Fails loudly if a matching rule breaks.
import assert from "node:assert/strict";
import { compileRules, DEFAULT_RULES_INPUT, dedupeHash, evaluate, requiredYears } from "../lib/match";
import { parseProfile, parseRules } from "../lib/settings-form";
import type { Job } from "../lib/types";
import { cleanJob, extractEmail, htmlToText } from "../lib/util";
import { parseWuzzufYears, wuzzufJobUrl } from "../lib/wuzzuf";
import { reasonGroup, reasonLabel } from "../lib/dropped";

const now = new Date("2026-12-12T00:00:00Z");
const job = (over: Partial<Job>): Job => ({
  source: "test", externalId: "1", title: "Software Engineer", company: "Acme", location: "Cairo, Egypt",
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
assert.equal(requiredYears("You have several years of hands-on L2 or L3 support or NOC experience."), 3); // vague = 3
// one-line description (no line breaks): a "plus" sentence must not hide the real requirement
assert.equal(requiredYears("Required Qualifications2–4 years of hands-on experience in Java.Familiarity with Docker and AWS is a plus.Good OOP."), 4);
assert.equal(requiredYears("Must have 1 year of experience.3+ years of experience with Kubernetes is a plus."), 1);
assert.equal(requiredYears("Multiple years of professional experience with Node.js"), 3);
assert.equal(requiredYears("We have served clients for many years."), null); // no experience word nearby
assert.equal(reason(job({ description: "You have several years of hands-on L2 support experience." })), "asks for 3 years");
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

// location (Egypt only) / language
assert.equal(reason(job({ remote: false, location: "Berlin" })), "not in Egypt");
assert.equal(reason(job({ remote: true, location: "Worldwide" })), "not in Egypt"); // worldwide remote dropped
assert.equal(reason(job({ remote: true, location: "" })), "not in Egypt");
assert.equal(reason(job({ remote: true, location: "Remote, Egypt" })), "keep");
assert.equal(reason(job({ remote: false, location: "Giza" })), "keep");
assert.equal(reason(job({ location: "Sofia, Bulgaria; Cairo Office" })), "keep");
assert.equal(reason(job({ location: "القاهرة" })), "keep");
assert.equal(reason(job({ location: "EG" })), "keep"); // JSearch country code only
assert.equal(reason(job({ location: "Cairo, EG" })), "keep");
assert.equal(reason(job({ location: "e.g. remote", remote: true })), "not in Egypt"); // not the country code
assert.equal(reason(job({ location: "Regensburg, DE" })), "not in Egypt");
assert.equal(reason(job({ description: "Fluent German (C1) required. Node.js" })), "foreign language required");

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
const NO_FIT = "no matching skills, not a dev/support title";
assert.equal(s("Product Designer", "Figma and user research"), NO_FIT);
assert.equal(s("Entry-Level Management - Fast-Track Leadership", "Entry level, no experience needed"), NO_FIT);
assert.equal(typeof s("Product Designer", "Design system in React"), "number"); // a skill saves it
assert.equal(typeof s("Junior Developer", "Figma only"), "number"); // a relevant title saves it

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

// Wuzzuf job details (structured "Experience Needed")
assert.equal(wuzzufJobUrl("https://wuzzuf.net/jobs/p/abc123-support-engineer-peznet-cairo-egypt?o=1&l=sp"), "https://wuzzuf.net/jobs/p/abc123-support-engineer-peznet-cairo-egypt");
assert.equal(wuzzufJobUrl("https://eg.linkedin.com/jobs/view/123"), undefined);
assert.equal(wuzzufJobUrl("https://wuzzuf.net.evil.com/jobs/p/x"), undefined);
assert.equal(wuzzufJobUrl("javascript:alert(1)"), undefined);
const page = (own: string) => `..."title":"Support Engineer",${own},"vacancies":1 ... related ..."workExperienceYears":{"min":0,"max":1}...`;
assert.equal(parseWuzzufYears(page(`"workExperienceYears":{"min":3,"max":10}`)), 10); // first range = page's job, top counts
assert.equal(parseWuzzufYears(page(`"workExperienceYears":{"min":1,"max":null}`)), 1); // no top -> minimum
assert.equal(parseWuzzufYears("<html>no state</html>"), null);
const yrs = (years: number | null) => { const v = evaluate(job({ description: "Node.js, no years mentioned" }), { now, years }); return v.keep ? `keep ${v.years}` : v.reason; };
assert.equal(yrs(10), "asks for 10 years"); // Peznet: Wuzzuf says 3 To 10 Years
assert.equal(yrs(2), "keep 2");
assert.equal(yrs(null), "keep null"); // no Wuzzuf value -> description decides

// every drop reason from evaluate() has a group in the Dropped tab
const reasons = [
  reason(job({ description: "3-5 years of experience" })), reason(job({ title: "Senior Engineer" })),
  reason(job({ title: "Product Designer", description: "Figma" })), reason(job({ location: "Berlin", remote: false })),
  reason(job({ jobType: "part_time" })), reason(job({ description: "Fluent German (C1) required" })),
  reason(job({ postedAt: new Date("2026-10-01") })), withRules(job({ title: "PHP Developer" })) as string,
];
assert.deepEqual(reasons.map((r) => reasonGroup(r)?.key), ["years", "title", "skills", "egypt", "type", "language", "age", "words"]);
assert.equal(reasonLabel("asks for 4 years"), "Asks for 4 years");

// dedupe across sources
assert.equal(dedupeHash({ company: "ACME Inc.", title: "Backend Engineer" }), dedupeHash({ company: "acme inc", title: "backend  engineer" }));

// text helpers + source mapping
assert.equal(htmlToText("<p>Hello &amp; <b>welcome</b></p><p>&lt;script&gt;</p>"), "Hello & welcome\n<script>");
assert.equal(extractEmail("Send CV to hr.team@acme.co.eg."), "hr.team@acme.co.eg");
assert.equal(cleanJob(job({ title: "Junior/Entry Level Coder &#8211; Remote", company: "A &amp; B" })).title, "Junior/Entry Level Coder – Remote");
assert.equal(cleanJob(job({ company: "A &amp; B" })).company, "A & B");

console.log("check.ts: all assertions passed");
