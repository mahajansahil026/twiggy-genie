import { z } from "zod";
import { hindiIntent } from "./hindi-intent.js";
import { head } from "./intent-weights.js";
import { classify } from "./focus.js";
import { encode, semantic } from "./rank.js";
import { exclusions } from "./restrictions.js";
import { parsePrice, parseMinutes, parsePeople } from "./recovery.js";

// Prompt classes have no tool authority. This classifier distinguishes
// information seeking from asking for a food order, never from approving it.
const classes = ["order", "query"];
const requestSchema = z
  .object({
    action: z.enum(["order", "query", "uncertain"]),
    source: z.enum(["explicit", "agreement", "encoder", "decoder", "abstain"]),
    vote: z.enum(["order", "query"]).nullable(),
    margin: z.number().finite().nullable(),
  })
  .strict();
const slots = z
  .object({
    quantity: z.number().int().min(1).max(100),
    cap: z.number().int().positive().optional(),
    minutes: z.number().int().positive().optional(),
    exclusions: z.array(z.string().max(40)).max(20),
    dish: z.string().max(100).optional(),
    diet: z.enum(["veg", "nonveg", "jain", "eggetarian"]).optional(),
  })
  .strict();

export async function classifyRequest(text: string, emit: (e: any) => void) {
  const start = Date.now();
  const direct =
    /^(?:please )?(?:order|get me|bring me|send me|deliver|mangwa|add|place (?:an?|my|the) order)\b/.test(
      text,
    );
  const ask =
    /^(?:find|show|search|list|where|when|who|how much|how long|which|what|is there|are there|do you have)\b/.test(
      text,
    );
  if (direct || ask)
    return requestSchema.parse({
      action: direct ? "order" : "query",
      source: "explicit",
      vote: null,
      margin: null,
    });
  let diff: number | undefined;
  if (semantic)
    try {
      const [q] = await encode([text]);
      if (q.length !== head.weights.length)
        throw Error("Unexpected encoder dimension");
      diff = q.reduce((s, x, i) => s + x * head.weights[i], head.bias);
      emit({ inference: "MiniLM intent", ms: Date.now() - start, ok: true });
    } catch {
      emit({ inference: "MiniLM intent", ms: Date.now() - start, ok: false });
    }
  const nearest = diff == null ? undefined : diff > 0 ? "order" : "query";
  const support = Math.abs(diff ?? 0);
  // This is distance from a decision boundary in logit units, not confidence.
  // Only spend a decoder call for a close decision or encoder outage.
  const vote =
    support < 0.4 ? await classify(text, classes, emit, {}, true) : undefined;
  const disagreement = nearest && vote && nearest !== vote;
  const source = disagreement
    ? "abstain"
    : nearest
      ? vote
        ? "agreement"
        : "encoder"
      : vote
        ? "decoder"
        : "abstain";
  const action = disagreement ? "uncertain" : (nearest ?? vote ?? "uncertain");
  return requestSchema.parse({
    action,
    source,
    vote: vote ?? null,
    margin: diff == null ? null : +support.toFixed(3),
  });
}

// Constrain the model output to typed, auditable fields. Slot values come
// from literal input and validated catalogue labels, never generated prices.
export async function extractIntent(
  text: string,
  args: any,
  emit: (e: any) => void,
  hindi?: string,
) {
  const signal =
    hindi && !/^(?:order|get me|mangwa|show|find)\b/.test(text)
      ? hindiIntent(hindi)
      : await classifyRequest(text, emit);
  const hard = slots.safeParse({
    quantity: args.quantity ?? parsePeople(text) ?? 1,
    cap: args.max_price ?? parsePrice(text),
    minutes: args.max_eta_minutes ?? parseMinutes(text),
    exclusions: args.allergens ?? exclusions(text).tags,
    dish: args.query,
    diet: args.diet,
  });
  if (!hard.success) return;
  return {
    ...signal,
    ...hard.data,
    budget: budgetEvidence(text, hard.data.cap),
  };
}
function budgetEvidence(text: string, cap?: number) {
  if (cap == null) return;
  const strict =
    /\b(?:under|below|less than)\s*(?:₹|inr|rs\.?)?\s*(\d+(?:\.\d+)?)\b|\b(\d+(?:\.\d+)?)\s+se kam\b/g;
  for (const m of text.matchAll(strict)) {
    const amount = Number(m[1] ?? m[2]);
    if (Math.ceil(amount) - 1 === cap) return { amount, inclusive: false };
  }
  return { amount: cap, inclusive: true };
}
const editPlan = slots.extend({
  quantity: z.number().int().min(0).max(100).optional(),
  action: z.enum(["quantity", "replace", "restrict"]),
  source: z.literal("explicit"),
  unverified: z.boolean(),
});
export function editIntent(
  action: "quantity" | "replace" | "restrict",
  quantity: number | undefined,
  dish: string | undefined,
  rules: any,
) {
  const out = editPlan.safeParse({
    action,
    quantity,
    dish,
    source: "explicit",
    exclusions: rules.allergens ?? [],
    minutes: rules.max_eta_minutes,
    cap: rules.max_price,
    diet: rules.diet,
    unverified: !!rules.unverified_exclusion,
  });
  return out.success ? out.data : undefined;
}
