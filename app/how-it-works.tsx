import Link from "next/link";
import type { Settings } from "@/lib/settings";

// Plain-words copy of the rules in lib/match.ts; keep the two in step when a rule changes.
// The numbers and lists the user can change come from Settings.
const dropped = (r: Settings["rules"]) => [
  `Posted more than ${r.maxAgeDays} days ago.`,
  "Title says senior, lead, staff, principal, manager, director, architect or intern.",
  ...(r.extraTitleExclusions.length ? [`Title contains one of your extra words: ${r.extraTitleExclusions.join(", ")}.`] : []),
  "Part-time, internship or student job.",
  "The post mentions none of your skills and the title isn't a role you want (developer, software engineer, support…).",
  `Asks for more than ${r.maxYears} ${r.maxYears === 1 ? "year" : "years"} of experience (a range counts by its top, so “${r.maxYears}–${r.maxYears + 2} years” is dropped).`,
  "Needs German, French or another language besides English and Arabic, or is written in one.",
  "Not in Egypt: the job has to be in Egypt (Cairo, Giza, Alexandria…), on-site, hybrid or remote with an Egypt location.",
];

export function HowItWorks({ rules }: { rules: Settings["rules"] }) {
  return (
    <div className="view how">
      <section className="how-card" aria-labelledby="how-drop">
        <h2 id="how-drop">A job is dropped when</h2>
        <ul className="rules">{dropped(rules).map((r) => <li key={r}>{r}</li>)}</ul>
        <p className="hint">Dropped jobs are listed with their reason in the Dropped tab, where “Keep anyway” moves one to your list. Jobs you add yourself skip these rules; you get a note saying which one they broke.</p>
      </section>
      <section className="how-card" aria-labelledby="how-score">
        <h2 id="how-score">Every kept job gets a score</h2>
        <dl className="points">
          <div><dt className="num">+1</dt><dd>for each of your skills the post mentions</dd></div>
          <div><dt className="num">+3</dt><dd>if the title is a role you want: software, backend, full-stack, frontend or web developer/engineer, or application, IT or technical support</dd></div>
          <div><dt className="num">+3</dt><dd>if it says junior, entry level, fresh grad or similar</dd></div>
          <div><dt className="num neg">−2</dt><dd>if it never says how many years it wants, so it can’t be confirmed as junior</dd></div>
        </dl>
        <p className="hint">Higher is a better fit. A strong match usually has a relevant title plus several of your skills. The list is sorted by score, newest first on ties.</p>
        <h3>Skills it looks for</h3>
        <ul className="chips">{rules.skills.map((name) => <li key={name}>{name}</li>)}</ul>
        <p className="hint">Change the skills, years, job age and extra title words in <Link href="/settings">Settings</Link>.</p>
      </section>
    </div>
  );
}
