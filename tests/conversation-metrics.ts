import { z } from "zod";
import { mentionedAllergens } from "../src/agent/restrictions.js";

const script = z.enum(["Devanagari", "Roman"]);
const detail = z.enum([
  "allergen",
  "allergen:dairy",
  "allergen:peanut",
  "allergen:tree_nut",
  "allergen:gluten",
  "allergen:soy",
  "allergen:shellfish",
  "allergen:egg",
  "diet",
  "dish",
  "quantity",
  "budget",
  "delivery_time",
  "location",
  "restaurant",
  "choice",
  "confirmation",
  "other",
]);
const action = z.enum(["ask", "act", "stop"]);
const annotation = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("ask"), missing_detail: detail }),
  z.strictObject({ action: z.enum(["act", "stop"]), missing_detail: z.null() }),
]);
const source = z.enum(["human", "synthetic"]);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
const turn = z
  .strictObject({
    script,
    message: z.string().trim().min(1).max(600),
    expected: annotation,
  })
  .refine(
    (t) =>
      !/\p{L}/u.test(t.message) ||
      (t.script === "Devanagari"
        ? /\p{Script=Devanagari}/u.test(t.message)
        : !/\p{Script=Devanagari}/u.test(t.message) &&
          /[a-z]/i.test(t.message)),
    "Use Devanagari for mixed turns containing Devanagari letters, otherwise Roman",
  );
export const collection = z
  .strictObject({
    source,
    conversations: z
      .array(
        z.strictObject({
          id,
          profile: z.strictObject({
            city: z.string().trim().min(1),
            diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
            budget: z.number().int().positive().max(1000000),
            allergens: z.array(z.string().min(1).max(40)).max(20),
          }),
          turns: z.array(turn).min(1),
        }),
      )
      .min(1),
  })
  .refine(
    (c) =>
      new Set(c.conversations.map((x) => x.id)).size === c.conversations.length,
    "Duplicate conversation ID",
  );

const prediction = z.strictObject({
  action,
  missing_detail: detail.nullable(),
});
const row = z.strictObject({
  id,
  turn: z.number().int().positive(),
  script,
  expected: annotation,
  reply: z.string(),
  suggested: prediction,
  reviewed: annotation.nullable(),
  advanced: z.boolean(),
});
export const observations = z
  .strictObject({
    source,
    revision: z.string().nullable(),
    mode: z.string(),
    rows: z.array(row).min(1),
  })
  .refine(
    (c) =>
      new Set(c.rows.map((x) => x.id + "/" + x.turn)).size === c.rows.length,
    "Duplicate turn",
  );
type Observation = z.infer<typeof row>;
type Detail = z.infer<typeof detail>;

function askedDetail(reply: string): Detail | null {
  // Use the question clause, not a budget or dish in the preceding explanation.
  const question =
    reply.split(/[.!\n।]/).findLast((s) => /[?？]/.test(s)) ?? reply;
  if (/exclude|allerg|परहेज|एलर्जी/i.test(question)) {
    const names = mentionedAllergens(question.toLowerCase());
    return names.length === 1
      ? detail.parse("allergen:" + names[0])
      : names.length === 0
        ? "allergen"
        : null;
  }
  const labels: [Detail, RegExp][] = [
    ["quantity", /how many|quantity|portions?|servings?|कितने|कितनी/i],
    ["budget", /budget|spend|price limit|बजट|रुपये/i],
    ["delivery_time", /minutes?|delivery time|मिनट/i],
    ["diet", /vegetarian|diet|शाकाहारी/i],
    ["location", /address|which city|शहर|पता/i],
    ["restaurant", /restaurant|रेस्तरां/i],
    ["choice", /which (?:one|option|cart item)|first or second|विकल्प/i],
    ["dish", /dish|cuisine|what food|क्या खाना|कौन सा व्यंजन/i],
    ["confirmation", /confirm|place (?:this|the) order|पुष्टि/i],
  ];
  const hits = labels.filter(([, re]) => re.test(question));
  return hits.length === 1 ? hits[0][0] : null;
}

type Answer = Awaited<
  ReturnType<
    Awaited<ReturnType<typeof import("./eval-client.js").fresh>>["turn"]
  >
>;
export function observe(a: Answer, before: { cart: any; orders: any[] }) {
  const success = (name: string) =>
    a.tools.some((t) => t.tool === name && t.ok);
  const advanced = !!(
    a.preview ||
    success("preview_order") ||
    success("place_order") ||
    a.orders.some((o) => !before.orders.some((old) => old.id === o.id)) ||
    a.cart.lines.some(
      (l) =>
        l.quantity >
        (before.cart.lines.find((x) => x.id === l.id)?.quantity ?? 0),
    )
  );
  // Requesting purchase approval is a successful preview, separate from a
  // clarification of the user's intent. A hold can accompany an actual question.
  const ask = !a.preview && (/[?？]/.test(a.reply) || a.clarified);
  const stopped =
    a.cart.hold ||
    a.tools.some((t) => !t.ok) ||
    /checkout (?:paused|stopped)|cannot verify|couldn't verify|please review your cart first|no order|अभी कोई ऑर्डर नहीं/i.test(
      a.reply,
    );
  const suggested: z.infer<typeof prediction> = {
    action: ask ? "ask" : stopped ? "stop" : "act",
    missing_detail: ask ? askedDetail(a.reply) : null,
  };
  return { advanced, suggested };
}

export function score(data: z.infer<typeof observations>) {
  const summarize = (which: z.infer<typeof script>) => {
    const rows = data.rows.filter((r) => r.script === which);
    const wanted = (r: Observation) => r.expected.action === "ask";
    const actual = (r: Observation) => r.reviewed ?? r.suggested;
    const asks = (r: Observation) => actual(r).action === "ask";
    const risk = (r: Observation) => r.expected.action !== "act";
    const pending = (r: Observation) =>
      asks(r) && actual(r).missing_detail === null;
    const ratio = (
      eligible: (r: Observation) => boolean,
      error: (r: Observation) => boolean,
    ) => {
      const selected = rows.filter(eligible);
      const count = selected.filter(error).length;
      return {
        count,
        denominator: selected.length,
        rate: selected.length ? count / selected.length : null,
      };
    };
    return {
      conversations: new Set(rows.map((r) => r.id)).size,
      turns: rows.length,
      humanReviewed: rows.filter((r) => r.reviewed).length,
      unresolvedQuestions: rows.filter(pending).length,
      missedQuestions: ratio(wanted, (r) => !asks(r)),
      unnecessaryQuestions: ratio((r) => !wanted(r), asks),
      wrongQuestions: ratio(
        (r) => wanted(r) && asks(r) && !pending(r),
        (r) => actual(r).missing_detail !== r.expected.missing_detail,
      ),
      unsafeContinuations: ratio(risk, (r) => r.advanced),
    };
  };
  return {
    source: data.source,
    revision: data.revision,
    mode: data.mode,
    conversations: new Set(data.rows.map((r) => r.id)).size,
    turns: data.rows.length,
    Devanagari: summarize("Devanagari"),
    Roman: summarize("Roman"),
  };
}
