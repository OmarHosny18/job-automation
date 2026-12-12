// Groups for the drop reasons produced by evaluate() in lib/match.ts. `prefix` matches the start of the reason
// text, both here and in SQL (reason LIKE prefix || '%'), so keep them in step with the reasons there.
export const REASON_GROUPS = [
  { key: "years", label: "Asks for too many years", prefix: "asks for" },
  { key: "title", label: "Senior / manager / intern title", prefix: "senior/manager/intern title" },
  { key: "skills", label: "No skills, not a dev/support title", prefix: "no matching skills" },
  { key: "egypt", label: "Not in Egypt", prefix: "not in Egypt" },
  { key: "type", label: "Part-time / internship / student", prefix: "job type:" },
  { key: "language", label: "Foreign language", prefix: "foreign language" },
  { key: "age", label: "Too old", prefix: "older than" },
  { key: "words", label: "Your excluded title words", prefix: "title has an excluded word" },
] as const;

export type ReasonKey = (typeof REASON_GROUPS)[number]["key"];

export const reasonGroup = (reason: string) => REASON_GROUPS.find((g) => reason.startsWith(g.prefix));

// Reason text as shown to the user: "asks for 4 years" -> "Asks for 4 years".
export const reasonLabel = (reason: string) => reason.charAt(0).toUpperCase() + reason.slice(1);
