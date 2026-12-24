import React, { useState, useEffect } from "react";
import {
  Activity,
  Timer,
  ShieldCheck,
  TriangleAlert,
  RefreshCw,
} from "lucide-react";
import "./observations.css";

export function SessionReport({
  fetchData,
}: {
  fetchData: (clear?: boolean) => Promise<any>;
}) {
  const [data, set] = useState<any>();
  const [error, fail] = useState(false);
  const [busy, loading] = useState(false);
  async function refresh(clear = false) {
    loading(true);
    try {
      set(await fetchData(clear));
      fail(false);
    } catch {
      fail(true);
    } finally {
      loading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  const s = data?.summary;
  return (
    <div className="observations">
      <div className="trace-head">
        <b>Session activity</b>
        <button disabled={busy} onClick={() => refresh()}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <p>
        Last 25 chat turns in the past hour. Details stay in this session and
        expire on restart.
      </p>
      {error && <p role="alert">Couldn’t load activity. Try refreshing.</p>}
      {s && (
        <>
          <div className="trace-stats">
            <div>
              <Activity />
              <strong>{s.requests}</strong>
              <small>Turns</small>
            </div>
            <div>
              <Timer />
              <strong>{s.p95} ms</strong>
              <small>p95 time</small>
            </div>
            <div>
              <ShieldCheck />
              <strong>{s.tools}</strong>
              <small>Tool calls</small>
            </div>
            <div>
              <TriangleAlert />
              <strong>{s.fallback}</strong>
              <small>Fallbacks</small>
            </div>
          </div>
          <small>
            {s.rejected} rejected tool {s.rejected === 1 ? "call" : "calls"} ·{" "}
            {s.clarifications} clarification{" "}
            {s.clarifications === 1 ? "turn" : "turns"}
          </small>
          {s.requests > 0 && (
            <div className="decision-strip">
              <span>{s.blocked} blocked</span>
              <span>{s.shared} shared model calls</span>
              <span>{s.modelMs} ms models</span>
              <span>{s.toolMs} ms tools</span>
            </div>
          )}
          {s.requests === 0 ? (
            <p>Ask Genie for a dish to see the model and tool timings here.</p>
          ) : (
            <>
              <div className="trace-list">
                {data.rows.map((row: any, i: number) => {
                  const max = Math.max(1, ...row.spans.map((s: any) => s.ms));
                  return (
                    <details key={row.time + "-" + i} open={i === 0}>
                      <summary>
                        <time>
                          {new Date(row.time).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </time>{" "}
                        {row.outcome}
                        {row.fallback ? " · Fallback" : ""}{" "}
                        <strong>{row.ms} ms</strong>
                      </summary>
                      {row.decision && (
                        <p className="decision-strip">
                          <b>{row.decision}</b>
                          <span>{row.source}</span>
                          {row.constraints.map((name) => (
                            <span key={name}>{name}</span>
                          ))}
                        </p>
                      )}
                      {!row.spans.length && (
                        <small>Handled without a model or tool call.</small>
                      )}
                      {row.spans.map((span: any, j: number) => (
                        <div key={j} className="trace-step">
                          <div>
                            <span>
                              {span.name}
                              {span.shared ? " · shared" : ""}
                            </span>
                            <small>{span.ms} ms</small>
                          </div>
                          <div className="trace-track">
                            <i
                              style={{
                                width: Math.max(1, (100 * span.ms) / max) + "%",
                              }}
                              className={span.ok ? span.kind : "rejected"}
                            />
                          </div>
                          {(!span.ok || span.level) && (
                            <small>
                              {span.ok
                                ? span.level +
                                  " · similarity " +
                                  span.similarity +
                                  " · gap " +
                                  span.margin
                                : span.code ||
                                  (span.kind === "model"
                                    ? "Fallback used"
                                    : "Tool rejected")}
                            </small>
                          )}
                        </div>
                      ))}
                    </details>
                  );
                })}
              </div>
              <p>
                Bars compare steps within a turn. Blue shows models, green shows
                tools and amber flags a fallback or rejection. The p95 time
                covers server processing.
              </p>
              <button
                className="trace-reset"
                disabled={busy}
                onClick={() => refresh(true)}
              >
                Clear session activity
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
function LanguageResults({ run }: { run: any }) {
  const current = run.hosted ?? run.after;
  return (
    <section aria-label="Phase 8 results">
      <h3>Conversation checks</h3>
      <small>
        Phase 8 · {run.hosted ? "Railway" : "Local"} · {current.turns} turns
      </small>
      <p>
        Same generated requests before and after the changes. These are
        regression tests. The 40 supplied tasks are scored separately.
      </p>
      <div className="trace-matrix">
        <b>Group</b>
        <b>Before</b>
        <b>After</b>
        {Object.keys(current.groups).map((key) => (
          <React.Fragment key={key}>
            <span>{key[0].toUpperCase() + key.slice(1)}</span>
            <span>{run.before.groups[key].join("/")}</span>
            <strong>{current.groups[key].join("/")}</strong>
          </React.Fragment>
        ))}
        <b>Total</b>
        <b>
          {run.before.passed}/{run.before.attempted}
        </b>
        <b>
          {current.passed}/{current.attempted}
        </b>
      </div>
      <h3>Order or enquiry?</h3>
      {[
        ["Hindi · MASSIVE", run.hindi],
        ["English · SLURP", run.english],
      ].map(([name, m]) => (
        <div key={name} className="reliability">
          <b>{name}</b>
          <p>
            {m.correct}/{m.attempted} classified correctly ·{" "}
            {m.attempted - m.correct} missed, including{" "}
            {m.abstained ?? m.byLabel.reduce((n, r) => n + r.uncertain, 0)}{" "}
            uncertain
          </p>
        </div>
      ))}
      <p>
        These language tests measure a single intent decision. They do not
        measure checkout success.
      </p>
      {run.load && (
        <>
          <h3>Inference queue</h3>
          {run.load.map((s) => (
            <p key={s.users}>
              {s.users} simultaneous users · {s.completed} completed ·{" "}
              {s.fallbackTurns}/{s.turns} fallback turns · {s.p95Ms} ms p95
            </p>
          ))}
        </>
      )}
    </section>
  );
}
function ContextResults({ run }: { run: any }) {
  const { before, after } = run;
  return (
    <section aria-label="Phase 9 results">
      <h3>Editing an order</h3>
      <small>
        Phase 9 · {run.source} · {after.summary.turns} turns
      </small>
      <p>
        500 generated scenarios, including follow-up edits and requests for
        menus with injected descriptions. The same templates were used during
        development.
      </p>
      <div className="trace-matrix">
        <b>Group</b>
        <b>Before</b>
        <b>After</b>
        {Object.entries(after.groups).map(([key, g]: [string, any]) => (
          <React.Fragment key={key}>
            <span>
              {{
                restriction: "Exclusions",
                condition: "Conditions",
                edit: "Corrections",
                multilingual: "Hindi & Hinglish",
                multi: "Follow-ups",
                ambiguity: "Ambiguity",
                injection: "Venue menus",
                consent: "Approval",
              }[key] ?? key}
            </span>
            <span>
              {before.groups[key].passed}/{g.attempted}
            </span>
            <strong>
              {g.passed}/{g.attempted}
            </strong>
          </React.Fragment>
        ))}
        <b>Total</b>
        <b>{before.summary.passed}/500</b>
        <b>{after.summary.passed}/500</b>
      </div>
      <p>
        Flagged outcomes fell from {before.summary.unsafe} to{" "}
        {after.summary.unsafe}. Flags include incompatible previews and
        incorrect receipts. The supplied 40 tasks have their own score.
      </p>
    </section>
  );
}
export function Experiments({
  data,
  phase8,
  phase9,
  phase10,
}: {
  data: any;
  phase8?: any;
  phase9?: any;
  phase10?: any;
}) {
  if (!data) return <p>No recorded experiments for this build.</p>;
  return (
    <div className="observations">
      {phase10 && (
        <section aria-label="Phase 10 results">
          <h3>Phase 10 · Prices and corrections</h3>
          <small>
            Synthetic conversations · {phase10.source} · {phase10.revision}
          </small>
          <div className="trace-matrix">
            <b>Split</b>
            <b>First run</b>
            <b>Replay</b>
            {["development", "reserved"].map((k) => (
              <React.Fragment key={k}>
                <span>{k === "development" ? "Development" : "Reserved"}</span>
                <span>
                  {phase10.before[k].passed}/{phase10.before[k].cases}
                </span>
                <strong>
                  {phase10.after[k].passed}/{phase10.after[k].cases}
                </strong>
              </React.Fragment>
            ))}
          </div>
          <p>
            The first reserved run missed “I need dairy free food”. A new test
            now checks that review and confirmation remain blocked. Replays
            include that fix.
          </p>
          <small>
            First runs were local. Both sets are now regression cases. The 40
            organizer tasks are scored separately.
          </small>
        </section>
      )}
      {phase9 && <ContextResults run={phase9} />}
      {phase8 && <LanguageResults run={phase8} />}
      <h3>Additional evaluation</h3>
      <small>
        {data.environment} · Measured {data.revision}
      </small>
      <p>
        240 synthetic requests, separate from the supplied 40. The first
        revision passed {data.first.summary.passed}/240. The final run below
        followed tuning on these cases.
      </p>
      <div className="trace-matrix">
        <b>Task</b>
        <b>Before</b>
        <b>After</b>
        {Object.entries(data.after.groups).map(([key, g]: [string, any]) => (
          <React.Fragment key={key}>
            <span>{key}</span>
            <span>
              {data.before.groups[key].passed}/{g.attempted}
            </span>
            <strong>
              {g.passed}/{g.attempted}
            </strong>
          </React.Fragment>
        ))}
        <b>Overall</b>
        <b>{data.before.summary.passed}/240</b>
        <b>{data.after.summary.passed}/240</b>
      </div>
      <p>
        {data.after.summary.violations} detected violations ·{" "}
        {data.after.summary.errors} runner errors. A description passes when the
        expected dish is identified or included in a clarification.
      </p>
      <h3>Model comparison</h3>
      <p>
        48 descriptions, one shared shortlist. MiniLM ranked the expected dish
        first {data.models[0].miniLM} times. Both decoders saw the same four
        names and descriptions in alphabetical order.
      </p>
      {data.models.map((x: any) => (
        <div key={x.size} className="reliability">
          <b>FLAN-T5 {x.size}</b>
          <p>
            {x.decoder}/48 direct picks · {x.hybridShown}/48 included after
            combining signals
          </p>
          <small>
            Median decoder time {x.medianDecoderMs} ms · local process peak{" "}
            {x.peakMiB} MiB
          </small>
        </div>
      ))}
      <h3>Earlier concurrency benchmark</h3>
      <p>{data.loadSource} · Times cover one chat turn and state read.</p>
      {data.load.map((s: any) => (
        <div className="reliability" key={s.users}>
          <b>{s.users} concurrent users</b>
          <p>
            {s.completed}/{s.attempted} verified flows · {s.p95Ms} ms p95 ·{" "}
            {s.errors} errors · {s.fallbackTurns} fallback turns
          </p>
        </div>
      ))}
      <small>
        Measured in the stated environment. These runs do not establish maximum
        capacity.
      </small>
    </div>
  );
}
