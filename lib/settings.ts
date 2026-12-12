import { sql } from "./db";
import { DEFAULT_RULES_INPUT } from "./match";

// Shared contract (phase 3 edits rules + profile, phase 4 edits email). Stored as one JSON row;
// each top-level section is saved on its own so the two never overwrite each other.
export type Settings = {
  rules: {
    skills: string[]; // skill names; built-in names (lib/match.ts SKILLS) use tuned regexes
    extraTitleExclusions: string[]; // extra words that drop a job when found in its title
    maxYears: number; // keep jobs asking for at most this many years (range top)
    maxAgeDays: number; // drop postings older than this
    minScore: number; // default minimum score on the job list
  };
  profile: { name: string; email: string; phone: string; portfolio: string; github: string; linkedin: string };
  email: { subject: string; body: string }; // phase 4 template; placeholders documented in lib/email.ts
  followup: { days: number }; // phase 5: "Follow up" shows this many days after the last sent email with no reply
};

export const DEFAULT_SETTINGS: Settings = {
  rules: { ...DEFAULT_RULES_INPUT, minScore: 1 },
  profile: { name: "", email: "", phone: "", portfolio: "", github: "", linkedin: "" },
  email: { subject: "", body: "" },
  followup: { days: 7 },
};

export async function getSettings(): Promise<Settings> {
  const [row] = await sql<{ data: Partial<Settings> }[]>`SELECT data FROM settings WHERE id = 1`;
  const d = row?.data ?? {};
  return {
    rules: { ...DEFAULT_SETTINGS.rules, ...d.rules },
    profile: { ...DEFAULT_SETTINGS.profile, ...d.profile },
    email: { ...DEFAULT_SETTINGS.email, ...d.email },
    followup: { ...DEFAULT_SETTINGS.followup, ...d.followup },
  };
}

// Replace one section. Callers validate the value first.
export async function saveSettingsSection<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  const patch = sql.json({ [key]: value });
  await sql`
    INSERT INTO settings (id, data) VALUES (1, ${patch})
    ON CONFLICT (id) DO UPDATE SET data = settings.data || ${patch}, updated_at = now()`;
}
