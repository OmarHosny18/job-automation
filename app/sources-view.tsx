import type { SourceInfo } from "./sources-panel";
import { TimeAgo } from "./time-ago";

const GROUPS = [
  { title: "Job search", note: "Google for Jobs in Egypt: Wuzzuf, LinkedIn Egypt, Tanqeeb and more. Free API: 200 requests a month, spend them when you like.", names: ["jsearch"] },
  { title: "Company career pages", note: "Companies with an office in Egypt, read straight from their hiring systems (data/companies.json).", names: ["greenhouse", "lever", "ashby"] },
];

const period = (days: number) => (days === 1 ? "a day" : `per ${days} days`);
const limitText = (s: SourceInfo) =>
  s.limit === null ? "No limit" : `Up to ${s.limit} ${s.limit === 1 ? s.unit.slice(0, -1) : s.unit} ${period(s.days)}`;

export function SourcesView({ sources }: { sources: SourceInfo[] }) {
  return (
    <div className="view">
      {GROUPS.map((g) => (
        <section key={g.title} className="src-group" aria-labelledby={`g-${g.names[0]}`}>
          <div className="src-group-head">
            <h2 id={`g-${g.names[0]}`}>{g.title}</h2>
            <p className="muted small">{g.note}</p>
          </div>
          <ul className="src-rows">
            {sources.filter((s) => g.names.includes(s.name)).map((s) => {
              const limited = s.limit !== null && s.used >= s.limit;
              const state = limited ? "limit" : !s.last ? "idle" : s.last.ok ? "ok" : "bad";
              return (
                <li key={s.name} className="src-row" data-state={state}>
                  <div>
                    <h3><span className="dot" aria-hidden /> {s.label}</h3>
                    <p className="muted">{s.about}</p>
                  </div>
                  <div className="src-cell">
                    <span className="cell-label">Limit</span>
                    <span>{limitText(s)}</span>
                    {s.limit !== null && (
                      <>
                        <span className="usage-bar" aria-hidden><span style={{ inlineSize: `${Math.min(100, (s.used / s.limit) * 100)}%` }} /></span>
                        <span className="muted small"><span className="num">{s.used}</span> of <span className="num">{s.limit}</span> {s.unit} used in the last {s.days === 1 ? "24 h" : `${s.days} days`}{limited && s.freeAt && <>, next one <TimeAgo iso={s.freeAt} /></>}</span>
                      </>
                    )}
                  </div>
                  <div className="src-cell">
                    <span className="cell-label">Last fetch</span>
                    {!s.last ? <span className="muted">Never fetched</span>
                      : s.last.ok ? (
                        <>
                          <span><span className="num">{s.last.kept}</span> kept of <span className="num">{s.last.fetched}</span></span>
                          <span className="muted small"><TimeAgo iso={s.last.at} />. The rest broke a rule.</span>
                        </>
                      ) : (
                        <>
                          <span className="bad-text">Failed <TimeAgo iso={s.last.at} /></span>
                          <span className="muted small">{s.last.error?.slice(0, 200)}</span>
                        </>
                      )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
