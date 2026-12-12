// Small helpers shared by server and client components (no directive on purpose).

export const SOURCE_LABEL: Record<string, string> = {
  remotive: "Remotive", arbeitnow: "Arbeitnow", jsearch: "JSearch",
  greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", paste: "Added by you",
};

// Job data is untrusted: only http/https links are ever rendered as hrefs.
export const safeHref = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000], ["month", 2_592_000], ["week", 604_800], ["day", 86_400], ["hour", 3_600], ["minute", 60],
];

export function ago(date: Date, now = Date.now()): string {
  const s = (date.getTime() - now) / 1000;
  for (const [unit, n] of UNITS) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), unit);
  return "just now";
}
