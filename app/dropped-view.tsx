import { sql } from "@/lib/db";
import { REASON_GROUPS, reasonGroup, reasonLabel } from "@/lib/dropped";
import { keepDropped } from "./actions";
import { SOURCE_LABEL, ago, safeHref } from "./format";

const PAGE_SIZE = 25;

type Row = {
  id: string; source: string; title: string; company: string; location: string; url: string;
  description: string; reason: string; posted_at: Date | null; last_seen: Date;
};
type Props = { q: string; source: string; reason: string; page: number };

// Jobs the rules dropped, newest first, with counts per reason so you can see which rule removes the most.
export async function DroppedView({ q, source, reason, page }: Props) {
  const group = REASON_GROUPS.find((g) => g.key === reason);
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const where = sql`WHERE true
    ${group ? sql`AND reason LIKE ${group.prefix + "%"}` : sql``}
    ${source ? sql`AND split_part(source, ':', 1) = ${source}` : sql``}
    ${q ? sql`AND (title ILIKE ${like} OR company ILIKE ${like} OR description ILIKE ${like})` : sql``}`;

  const [rows, [{ total }], byReason] = await Promise.all([
    sql<Row[]>`SELECT id, source, title, company, location, url, description, reason, posted_at, last_seen
      FROM dropped_jobs ${where} ORDER BY last_seen DESC, id DESC LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    sql<{ total: number }[]>`SELECT count(*)::int AS total FROM dropped_jobs ${where}`,
    sql<{ reason: string; n: number }[]>`SELECT reason, count(*)::int AS n FROM dropped_jobs GROUP BY reason`,
  ]);

  const counts = new Map<string, number>();
  for (const r of byReason) {
    const key = reasonGroup(r.reason)?.key ?? "other";
    counts.set(key, (counts.get(key) ?? 0) + r.n);
  }
  const all = byReason.reduce((n, r) => n + r.n, 0);
  const href = (params: Record<string, string>) =>
    `/?${new URLSearchParams(Object.entries({ view: "dropped", q, source, reason, ...params }).filter(([, v]) => v))}`;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="view">
      <p className="muted results-sub">
        Every job a rule removed, with the reason. Spot a near-miss? <strong>Keep anyway</strong> moves it to your list.
      </p>

      <nav className="reason-chips" aria-label="Filter by reason">
        <a href={href({ reason: "", page: "" })} aria-current={!group ? "page" : undefined}>All <span className="num">{all}</span></a>
        {REASON_GROUPS.filter((g) => counts.get(g.key)).map((g) => (
          <a key={g.key} href={href({ reason: g.key, page: "" })} aria-current={group?.key === g.key ? "page" : undefined}>
            {g.label} <span className="num">{counts.get(g.key)}</span>
          </a>
        ))}
      </nav>

      {rows.length === 0 ? (
        <div className="empty">
          <h2>{all === 0 ? "Nothing dropped yet" : "No dropped jobs match"}</h2>
          <p>{all === 0 ? "Dropped jobs are saved from the next “Fetch new jobs” on." : "Try another reason or clear the search."}</p>
        </div>
      ) : (
        <ol className="jobs dropped">
          {rows.map((d) => {
            const link = safeHref(d.url);
            const src = d.source.split(":")[0];
            return (
              <li key={d.id} className="job">
                <div className="job-body">
                  <h3 className="job-title" dir="auto">{link ? <a href={link} target="_blank" rel="noopener noreferrer">{d.title}</a> : d.title}</h3>
                  <p className="job-org" dir="auto">{d.company}<span className="muted"> · {d.location || "Location not given"}</span></p>
                  <ul className="facts">
                    <li className="fact warn">{reasonLabel(d.reason)}</li>
                    <li className="fact">Seen {ago(d.last_seen)}</li>
                    <li className="fact">via {SOURCE_LABEL[src] ?? src}</li>
                  </ul>
                  <details className="desc">
                    <summary>Read description</summary>
                    <p dir="auto">{d.description}</p>
                  </details>
                </div>
                <div className="job-side">
                  <form action={keepDropped}>
                    <input type="hidden" name="id" value={d.id} />
                    <button className="btn">Keep anyway</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? <a href={href({ page: String(page - 1) })} className="btn">Previous</a> : <span />}
          <span className="muted">Page <span className="num">{page}</span> of <span className="num">{pages}</span></span>
          {page < pages ? <a href={href({ page: String(page + 1) })} className="btn">Next</a> : <span />}
        </nav>
      )}
    </div>
  );
}
