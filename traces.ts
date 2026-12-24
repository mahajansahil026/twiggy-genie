// Private, bounded session diagnostics. Never retain prompts, responses,
// model text, tokens, receipt IDs, profile attributes or raw arguments.
type Span = {
  kind: "model" | "tool";
  shared?: boolean;
  name: string;
  ok: boolean;
  ms: number;
  code?: string;
  level?: string;
  similarity?: number;
  margin?: number;
};
type Turn = {
  time: number;
  ms: number;
  outcome: string;
  spans: Span[];
  fallback: boolean;
  decision?: string;
  source?: string;
  constraints?: string[];
};
const sessions = new Map<string, Turn[]>();
const windowMs = 60 * 60 * 1000;
export function clearTraces(key: string) {
  sessions.delete(key);
}
function recent(key: string) {
  const turns = (sessions.get(key) || []).filter(
    (row) => row.time > Date.now() - windowMs,
  );
  if (!turns.length) sessions.delete(key);
  return turns;
}
setInterval(() => {
  for (const key of sessions.keys()) {
    const rows = recent(key);
    if (rows.length) sessions.set(key, rows);
  }
}, 60_000).unref();
export function readTraces(key: string) {
  const rows = recent(key);
  const timings = rows.map((r) => r.ms).sort((a, b) => a - b);
  const spans = rows.flatMap((r) => r.spans);
  return {
    rows,
    summary: {
      requests: rows.length,
      blocked: rows.filter((r) => r.outcome === "Blocked").length,
      shared: spans.filter((x) => x.shared).length,
      modelMs: spans
        .filter((x) => x.kind === "model")
        .reduce((n, x) => n + x.ms, 0),
      toolMs: spans
        .filter((x) => x.kind === "tool")
        .reduce((n, x) => n + x.ms, 0),
      p95: timings[Math.ceil(timings.length * 0.95) - 1] ?? 0,
      tools: spans.filter((x) => x.kind === "tool").length,
      rejected: spans.filter((x) => !x.ok && x.kind === "tool").length,
      fallback: rows.filter((r) => r.fallback).length,
      clarifications: rows.filter((r) => r.outcome === "Clarification").length,
    },
  };
}
export function traceTurn(key: string) {
  const time = Date.now(),
    spans: Span[] = [];
  let decision: string | undefined,
    source: string | undefined,
    constraints: string[] = [];
  let stage = "Reply",
    preview = false,
    hold = false;
  return {
    record(e: any) {
      if (e.intent) {
        const i = e.intent;
        // Whitelist categories only. Values and free-form text stay out of diagnostics.
        if (
          [
            "quantity",
            "order",
            "query",
            "uncertain",
            "replace",
            "restrict",
          ].includes(i.action)
        )
          decision = i.action;
        if (
          [
            "hindi",
            "explicit",
            "encoder",
            "decoder",
            "agreement",
            "abstain",
          ].includes(i.source)
        )
          source = i.source;
        constraints = [
          i.cap != null ? "price" : "",
          i.minutes != null ? "ETA" : "",
          i.exclusions?.length ? "exclusions" : "",
          i.diet ? "diet" : "",
          i.unverified ? "unverified" : "",
        ].filter(Boolean);
      }
      if (e.decision)
        stage =
          (
            {
              clarify: "Clarification",
              quote: "Price simulation",
              search: "Search",
              personalize: "Recommendations",
              plan: "Meal plan",
            } as any
          )[e.decision] || stage;
      if (e.preview) preview = true;
      if (e.dishes && e.swap) stage = "Replacement";
      if (e.alternatives) stage = "Alternatives";
      if (e.tool || e.inference) {
        if (spans.length < 20)
          spans.push({
            kind: e.tool ? "tool" : "model",
            name: String(e.tool || e.inference).slice(0, 65),
            ms: e.ms,
            ok: e.ok,
            code: e.code,
            shared: e.shared || undefined,
            level: e.level,
            similarity: e.similarity,
            margin: e.margin,
          });
        if (e.code === "CHECKOUT_PAUSED") hold = true;
      }
    },
    finish(answer?: string) {
      const last = spans.filter((x) => x.kind === "tool").at(-1);
      const outcome = !answer
        ? "Interrupted"
        : hold || answer.startsWith("Checkout paused")
          ? "Blocked"
          : last && !last.ok
            ? "Tool rejected"
            : preview
              ? "Review"
              : last?.name === "place_order"
                ? "Placed"
                : last?.name === "track_order"
                  ? "Tracking"
                  : last?.name === "cancel_order"
                    ? "Cancelled"
                    : stage;
      const row = {
        time,
        ms: Date.now() - time,
        spans,
        outcome,
        decision,
        source,
        constraints,
        fallback: spans.some((x) => x.kind === "model" && !x.ok),
      };
      const rows = [row, ...recent(key)].slice(0, 25);
      sessions.delete(key);
      sessions.set(key, rows);
      if (sessions.size > 300) sessions.delete(sessions.keys().next().value!);
    },
  };
}
