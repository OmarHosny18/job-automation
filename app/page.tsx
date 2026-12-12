import Link from "next/link";
import { sql } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { STATUSES, STATUS_LABEL, type Status } from "@/lib/status";
import { SOURCES } from "@/lib/sources";
import { TITLES } from "@/lib/sources/jsearch";
import { SOURCE_LABEL } from "./format";
import { DroppedView } from "./dropped-view";
import { HowItWorks } from "./how-it-works";
import { JobRow, type JobRowData } from "./job-row";
import { PasteForm } from "./paste-form";
import { RepliesButton } from "./replies-button";
import { SourcesPanel, type SourceInfo } from "./sources-panel";
import { SourcesView } from "./sources-view";

const PAGE_SIZE = 25;
const ABOUT: Record<string, string> = {
  remotive: "Remote-only job board. Its free API allows about 4 calls a day and each fetch uses 3, so once a day. Posts show up 24 h late.",
  arbeitnow: "European job board. Many posts are in German; those are dropped by the language rule.",
  jsearch: `Google for Jobs in Egypt (Wuzzuf, LinkedIn Egypt, Tanqeeb…). Each fetch runs 2 searches, Cairo and all of Egypt, with different titles taking turns: ${TITLES.join(", ")}. Each fetch uses 2 of the free 200 requests a month; fetch whenever you like until they run out.`,
  greenhouse: "Careers pages of the companies in data/companies.json that use Greenhouse.",
  lever: "Careers pages of the companies in data/companies.json that use Lever.",
  ashby: "Careers pages of the companies in data/companies.json that use Ashby.",
};

type Run = { source: string; ran_at: Date; ok: boolean; fetched: number; kept: number; error: string | null };
type RecentRun = { source: string; ran_at: Date };
type View = "jobs" | "sources" | "rules" | "dropped";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Home({ searchParams }: Props) {
  const [sp, settings] = await Promise.all([searchParams, getSettings()]);
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = param("q").trim().slice(0, 100);
  const source = param("source");
  const defaultMin = settings.rules.minScore;
  const min = param("min") === "" ? defaultMin : Number.parseInt(param("min"), 10) || 0;
  // "" = everything except rejected; "all" = everything; "followup" = follow-up due; otherwise one status.
  const status = ["all", "followup", ...STATUSES].includes(param("status")) ? param("status") : "";
  const view: View = (["sources", "rules", "dropped"] as const).find((v) => v === param("view")) ?? "jobs";
  const page = Math.max(1, Number.parseInt(param("page"), 10) || 1);
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;

  // Follow-up due: still "applied" and the last sent email (application or follow-up) is older than N days.
  const due = sql`(status = 'applied' AND (SELECT max(sent_at) FROM emails e WHERE e.job_id = jobs.id AND e.status = 'sent')
    < now() - make_interval(days => ${settings.followup.days}))`;
  const where = sql`
    WHERE (score >= ${min} OR source = 'paste' OR ${status === "followup"})
    ${source ? sql`AND split_part(source, ':', 1) = ${source}` : sql``}
    ${status === "" ? sql`AND status <> 'rejected'` : status === "all" ? sql`` : status === "followup" ? sql`AND ${due}` : sql`AND status = ${status}`}
    ${q ? sql`AND (title ILIKE ${like} OR company ILIKE ${like} OR description ILIKE ${like})` : sql``}`;

  const windowDays = Math.max(1, ...SOURCES.map((e) => e.limit?.days ?? 1));
  const [jobs, [{ total }], runs, recent, [{ checked }], [{ droppedTotal }]] = await Promise.all([
    sql<JobRowData[]>`SELECT *, ${due} AS followup_due FROM jobs ${where}
      ORDER BY score DESC, coalesce(posted_at, fetched_at) DESC
      LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    sql<{ total: number }[]>`SELECT count(*)::int AS total FROM jobs ${where}`,
    sql<Run[]>`SELECT DISTINCT ON (source) source, ran_at, ok, fetched, kept, error
      FROM source_runs ORDER BY source, ran_at DESC`,
    sql<RecentRun[]>`SELECT source, ran_at FROM source_runs
      WHERE ran_at > now() - make_interval(days => ${windowDays}) ORDER BY ran_at`,
    sql<{ checked: Date | null }[]>`SELECT max(checked_at) AS checked FROM emails`,
    sql<{ droppedTotal: number }[]>`SELECT count(*)::int AS "droppedTotal" FROM dropped_jobs`,
  ]);

  const sources: SourceInfo[] = SOURCES.map(({ source: { name }, limit }) => {
    const run = runs.find((r) => r.source === name);
    const days = limit?.days ?? 1;
    const perRun = limit?.requestsPerRun ?? 1;
    const inWindow = recent.filter((r) => r.source === name && r.ran_at.getTime() > Date.now() - days * 86_400_000);
    return {
      name, label: SOURCE_LABEL[name] ?? name, about: ABOUT[name] ?? "",
      limit: limit ? limit.runs * perRun : null, used: inWindow.length * perRun, days,
      unit: limit?.requestsPerRun ? "requests" : "fetches",
      // The oldest run in the window is the one that drops out first.
      freeAt: inWindow[0] ? new Date(inWindow[0].ran_at.getTime() + days * 86_400_000).toISOString() : null,
      last: run ? { at: run.ran_at.toISOString(), ok: run.ok, fetched: run.fetched, kept: run.kept, error: run.error } : null,
    };
  });

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const keep = { q, source, min: String(min), status };
  const pageHref = (p: number) => `/?${new URLSearchParams({ ...keep, page: String(p) })}`;
  const tabHref = (v: View) => `/?${new URLSearchParams(v === "jobs" ? keep : { ...keep, view: v })}`;
  const filtered = q !== "" || source !== "" || min !== defaultMin || status !== "";
  const everFetched = runs.length > 0;
  const tabs: [View, string, number?][] = [["jobs", "Jobs", total], ["dropped", "Dropped", droppedTotal], ["sources", "Sources"], ["rules", "How matching works"]];

  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand">
          <h1 className="wordmark">Job Hunt</h1>
          <p className="muted small">Junior backend and full-stack roles in Egypt.</p>
          <Link href="/settings" className="btn settings-link">Settings <span className="muted small">rules · profile</span></Link>
        </div>

        <SourcesPanel sources={sources} />
        <RepliesButton checked={checked?.toISOString() ?? null} days={settings.followup.days} />

        <form className="filters" role="search" aria-labelledby="filters-h">
          <h2 id="filters-h">Filter</h2>
          <label>Search
            <input type="search" name="q" defaultValue={q} placeholder="Title, company or text" maxLength={100} />
          </label>
          <div className="filter-pair">
            <label>Source
              <select name="source" defaultValue={source}>
                <option value="">All</option>
                {[...SOURCES.map((s) => s.source.name), "paste"].map((v) => <option key={v} value={v}>{SOURCE_LABEL[v] ?? v}</option>)}
              </select>
            </label>
            <label>Min score
              <input name="min" type="number" defaultValue={min} min={-5} max={30} />
            </label>
          </div>
          <label>Status
            <select name="status" defaultValue={status}>
              <option value="">Not rejected</option>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              <option value="followup">Follow up due</option>
              <option value="all">All, including rejected</option>
            </select>
          </label>
          <p className="hint">Score {defaultMin}+ (your default, set in Settings) hides weak matches. Jobs you added always show. Track each job with its status menu.</p>
          <div className="row">
            <button className="btn">Apply filters</button>
            {filtered && <a href="/" className="link-quiet">Reset</a>}
          </div>
        </form>
      </aside>

      <main className="results">
        <nav className="tabs" aria-label="Views">
          {tabs.map(([v, label, count]) => (
            <a key={v} href={tabHref(v)} aria-current={view === v ? "page" : undefined}>
              {label}{count !== undefined && <span className="num count">{count}</span>}
            </a>
          ))}
        </nav>

        {view === "dropped" ? <DroppedView q={q} source={source} reason={param("reason")} page={page} />
          : view === "sources" ? <SourcesView sources={sources} />
          : view === "rules" ? <HowItWorks rules={settings.rules} />
          : (
          <div className="view">
            <p className="muted results-sub">
              {q && <>“{q}” · </>}{source ? SOURCE_LABEL[source] ?? source : "All sources"} · {status === "" ? "not rejected" : status === "all" ? "any status" : status === "followup" ? "follow up due" : STATUS_LABEL[status as Status]} · score {min} or higher · best fit first
            </p>

            <PasteForm />

            {jobs.length === 0 ? (
              <div className="empty">
                {filtered ? (
                  <>
                    <h2>No jobs match these filters</h2>
                    <p>Try a lower minimum score, a shorter search, or all sources.</p>
                    <a href="/" className="btn">Clear filters</a>
                  </>
                ) : everFetched ? (
                  <>
                    <h2>Nothing scored {min} or higher yet</h2>
                    <p>Every fetched job either broke a rule or scored low. Set the minimum score to 0, fetch again tomorrow, or add a job you found yourself.</p>
                    <a href={tabHref("rules")} className="btn">See the rules</a>
                  </>
                ) : (
                  <>
                    <h2>No jobs yet</h2>
                    <p>Press <strong>Fetch new jobs</strong> to pull listings from {SOURCES.length} sources. Jobs that fit your rules show up here, best match first.</p>
                  </>
                )}
              </div>
            ) : (
              <ol className="jobs">
                {jobs.map((j, i) => <JobRow key={j.id} job={j} index={i} />)}
              </ol>
            )}

            {pages > 1 && (
              <nav className="pager" aria-label="Pages">
                {page > 1 ? <a href={pageHref(page - 1)} className="btn">Previous</a> : <span />}
                <span className="muted">Page <span className="num">{page}</span> of <span className="num">{pages}</span></span>
                {page < pages ? <a href={pageHref(page + 1)} className="btn">Next</a> : <span />}
              </nav>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
