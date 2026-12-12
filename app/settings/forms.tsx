"use client";

import { useActionState, type ReactNode } from "react";
import { rescore } from "../actions";
import { saveFollowup, saveProfile, saveRules } from "./actions";
import { ChipsInput } from "./chips-input";
import styles from "./page.module.css";
import type { Settings } from "@/lib/settings";

function Message({ state }: { state: { ok: boolean; message: string } | null }) {
  return state ? <p className={state.ok ? "msg ok" : "msg bad"} role="status">{state.message}</p> : null;
}

// One setting: what it is and why on the left, the control on the right.
function Row({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        {htmlFor ? <label htmlFor={htmlFor} className={styles.rowLabel}>{label}</label> : <p className={styles.rowLabel}>{label}</p>}
        <p className="hint">{hint}</p>
      </div>
      <div className={styles.rowControl}>{children}</div>
    </div>
  );
}

export function RulesForm({ rules }: { rules: Settings["rules"] }) {
  const [state, action, pending] = useActionState(saveRules, null);
  const [rescoreMsg, rescoreAction, rescoring] = useActionState(rescore, null);
  return (
    <>
      <form action={action}>
        <Row label="Your skills" htmlFor="skills" hint="Each one a job mentions adds +1 to its score. Common names (Go, Node.js, React…) use tuned matching; anything else matches as a whole word.">
          <ChipsInput name="skills" id="skills" values={rules.skills} placeholder="Add a skill, press Enter" max={60} />
        </Row>
        <Row label="Experience" htmlFor="maxYears" hint="For a range like “1–3 years” the top number counts.">
          <p className={styles.sentence}>
            Keep jobs asking up to
            <input id="maxYears" name="maxYears" type="number" min={0} max={10} defaultValue={rules.maxYears} className={styles.inlineNum} />
            years
          </p>
        </Row>
        <Row label="Freshness" htmlFor="maxAgeDays" hint="Older postings are skipped when fetching.">
          <p className={styles.sentence}>
            Posted in the last
            <input id="maxAgeDays" name="maxAgeDays" type="number" min={1} max={90} defaultValue={rules.maxAgeDays} className={styles.inlineNum} />
            days
          </p>
        </Row>
        <Row label="Drop titles with" htmlFor="extraTitleExclusions" hint="On top of senior, lead, manager, director, architect and intern, which are always dropped.">
          <ChipsInput name="extraTitleExclusions" id="extraTitleExclusions" values={rules.extraTitleExclusions} placeholder="PHP, SAP, Salesforce…" max={40} />
        </Row>
        <Row label="Default minimum score" htmlFor="minScore" hint="The job list hides lower scores unless you change the filter.">
          <p className={styles.sentence}>
            Show scores of
            <input id="minScore" name="minScore" type="number" min={-5} max={30} defaultValue={rules.minScore} className={styles.inlineNum} />
            and up
          </p>
        </Row>
        <div className={styles.footer}>
          <button className="btn primary" disabled={pending}>{pending ? "Saving…" : "Save rules"}</button>
          <Message state={state} />
        </div>
      </form>
      <form action={rescoreAction} className={styles.rescore}>
        <button className="btn" disabled={rescoring}>{rescoring ? "Re-scoring…" : "Re-score saved jobs"}</button>
        <p className="hint" role="status">{rescoreMsg ?? "New rules apply to the next fetch. This updates the scores of jobs you already have; nothing is deleted."}</p>
      </form>
    </>
  );
}

export function ProfileForm({ profile }: { profile: Settings["profile"] }) {
  const [state, action, pending] = useActionState(saveProfile, null);
  const field = (name: keyof Settings["profile"], label: string, type = "text", placeholder = "", autoComplete = "off") => (
    <label>
      {label}
      <input name={name} type={type} defaultValue={profile[name]} placeholder={placeholder} maxLength={300} autoComplete={autoComplete} />
    </label>
  );
  return (
    <form action={action}>
      <Row label="Name and contact" hint="Goes into the greeting and signature of your application emails.">
        <div className={styles.fields}>
          {field("name", "Full name", "text", "", "name")}
          {field("email", "Email", "email", "you@example.com", "email")}
          {field("phone", "Phone", "tel", "+20 …", "tel")}
        </div>
      </Row>
      <Row label="Links" hint="Added under your signature. Full links starting with https://.">
        <div className={styles.fields}>
          {field("portfolio", "Portfolio", "url", "https://")}
          {field("github", "GitHub", "url", "https://github.com/")}
          {field("linkedin", "LinkedIn", "url", "https://linkedin.com/in/")}
        </div>
      </Row>
      <div className={styles.footer}>
        <button className="btn primary" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
        <Message state={state} />
      </div>
    </form>
  );
}

export function FollowupForm({ days }: { days: number }) {
  const [state, action, pending] = useActionState(saveFollowup, null);
  return (
    <form action={action}>
      <Row label="Follow-up reminder" htmlFor="days" hint="Applied jobs with no reply get a “Follow up” badge. The follow-up is drafted in the same Gmail thread and only sent after you confirm it.">
        <p className={styles.sentence}>
          Remind me after
          <input id="days" name="days" type="number" min={1} max={60} defaultValue={days} className={styles.inlineNum} />
          days without a reply
        </p>
      </Row>
      <div className={styles.footer}>
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save reminder"}</button>
        <Message state={state} />
      </div>
    </form>
  );
}
