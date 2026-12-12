import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { DEFAULT_TEMPLATE } from "@/lib/email";
import { getSettings } from "@/lib/settings";
import { TemplateEditor } from "../jobs/[id]/forms";
import { FollowupForm, ProfileForm, RulesForm } from "./forms";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Settings · Job Hunt" };

const SECTIONS = [
  { id: "rules", label: "Matching rules", note: "Which jobs are kept and how they're scored" },
  { id: "profile", label: "Your profile", note: "Details used in your emails" },
  { id: "email", label: "Email template", note: "Starting text for new application emails" },
] as const;
type Section = (typeof SECTIONS)[number]["id"];
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SettingsPage({ searchParams }: Props) {
  await connection(); // read settings per request, never at build time
  const [sp, { rules, profile, email, followup }] = await Promise.all([searchParams, getSettings()]);
  const section: Section = SECTIONS.find((s) => s.id === sp.section)?.id ?? "rules";
  const template = email.subject && email.body ? email : DEFAULT_TEMPLATE;
  const filled = Object.values(profile).filter(Boolean).length;

  return (
    <div className={styles.page}>
      <aside className={styles.side}>
        <Link href="/" className="link-quiet small">← Back to jobs</Link>
        <h1 className={styles.title}>Settings</h1>
        <nav className={styles.nav} aria-label="Settings sections">
          {SECTIONS.map((s) => (
            <Link key={s.id} href={s.id === "rules" ? "/settings" : `/settings?section=${s.id}`} aria-current={section === s.id ? "page" : undefined}>
              <span>{s.label}</span>
              <span className={styles.navNote}>{s.note}</span>
            </Link>
          ))}
        </nav>
      </aside>

      <main className={styles.main}>
        {section === "rules" ? (
          <section className={styles.section} aria-labelledby="rules-h">
            <header className={styles.sectionHead}>
              <h2 id="rules-h">Matching rules</h2>
              <p className="muted">
                Right now: junior jobs asking up to <strong>{rules.maxYears}</strong> years, posted in the last <strong>{rules.maxAgeDays}</strong> days,
                scored on <strong>{rules.skills.length}</strong> skills. The list shows scores of <strong>{rules.minScore}</strong> and up.
              </p>
            </header>
            <RulesForm rules={rules} />
          </section>
        ) : section === "email" ? (
          <section className={styles.section} aria-labelledby="email-h">
            <header className={styles.sectionHead}>
              <h2 id="email-h">Email template</h2>
              <p className="muted">
                The starting text for every new application email. Each draft fills it in with the job and your profile, and you can
                still edit a draft before sending. {email.subject && email.body ? "Using your own template." : "Using the built-in template."}
              </p>
            </header>
            <TemplateEditor template={template} open />
            <FollowupForm days={followup.days} />
          </section>
        ) : (
          <section className={styles.section} aria-labelledby="profile-h">
            <header className={styles.sectionHead}>
              <h2 id="profile-h">Your profile</h2>
              <p className="muted">Fills in your application emails. Stored only in your local database. {filled} of 6 filled in.</p>
            </header>
            <ProfileForm profile={profile} />
          </section>
        )}
      </main>
    </div>
  );
}
