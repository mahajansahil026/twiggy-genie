import { z } from "zod";
import { parsePeople, parsePrice } from "./recovery.js";
import { findLine } from "./followup.js";
const simulation = z
  .object({
    operation: z.enum([
      "set",
      "add",
      "remove",
      "double",
      "current",
      "second",
      "ask",
    ]),
    portions: z.number().int().min(0).max(100),
    cap: z.number().int().nonnegative().optional(),
    target: z.string().max(80).optional(),
  })
  .strict();
const numbers = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/g;

// This interpreter has no write capability. Ambiguous quotes must never
// fall through to "add" parsing. Treat the price in a question as hypothetical.
export function quotePlan(text: string) {
  // Answer a question about the existing price without tightening the budget.
  // A condition ("only if…") must still take the restriction path.
  if (
    /^(?:(?:can|could) (?:i|we) afford (?:it|that|this|my cart|this order)|is (?:it|this|that|my cart) (?:within|under) (?:my|our) budget|how much (?:is|does) (?:that|it|this|my cart)(?: cost)?)$/.test(
      text,
    )
  )
    return simulation.parse({ operation: "current", portions: 0 });
  const current = text.match(
    /^(?:(?:can|could) you (?:tell me|check) (?:if|whether)|is|would) (?:that|this|it|(?:my |the )?(?:cart|bill|total|order))(?: be| come to| is)? ((?:under|below|within|at most|less than|up to) (?:₹\s*|rs\.? ?|inr )?\d+(?:\.\d+)?(?: rupees)?)(?: in total| altogether)?(?:,? (?:including|with) (?:delivery(?: fees?| charges?)?|all fees|everything))?$/,
  );
  if (current) {
    const cap = parsePrice(current[1]);
    if (cap != null && cap >= 0)
      return simulation.parse({ operation: "current", portions: 0, cap });
  }
  if (
    !/^(?:(?:can|could|would) you (?:please )?tell me )?(?:how much|price for|quote for|what if|what would|what(?:'s| is) the total|(?:can|could) (?:we|i) (?:afford|get)|would .+ fit |if i |if we )/.test(
      text,
    )
  )
    return;
  if (
    !/\b(?:how much|what if (?:i|we) (?:add|get|order|have|take)|price|cost|total|afford|quote|fit|double|remove|added|pay|for \d+|under|below|within)\b/.test(
      text,
    )
  )
    return;
  if (
    /\b(?:without|allerg\w*|avoid|exclude|diet|minutes?|mins?|instead|swap|replace|skip|no|don't|not)\b/.test(
      text,
    )
  )
    return;
  // "A second dosa" is a proposed total of two. Keep an unknown
  // dish name so that a different line cannot be priced by accident.
  const second = text.match(
    /^(?:(?:can|could|would) you (?:please )?tell me )?how much(?: more| extra)? would a second ([a-z -]+?) cost$/,
  );
  if (second) {
    const target = second[1];
    if (target.length > 80)
      return simulation.parse({ operation: "ask", portions: 0 });
    return simulation.parse({
      operation: "second",
      portions: 2,
      target: /^(?:one|portion|serving)$/.test(target) ? undefined : target,
    });
  }
  const q = text
    .replace(/\bof (?:the )?same(?: dish| item)?(?= cost| in total|$)/, "")
    .trim()
    .replace(/\b(?:a pair|a second one)\b/g, "two")
    .replace(/\banother one\b/g, "one more");
  const pricing = q.match(
    /\b(?:under|below|within|up to|at most|less than|for(?= (?:₹|rs|\d{3}))) (?:₹|rs\.? |inr )?\d+(?:\.\d+)?(?: rupees)?\b/,
  );
  const body = pricing ? q.replace(pricing[0], "") : q;
  const values =
    body.replace(/(?:the )?(?:first|second|third) one/g, "").match(numbers) ??
    [];
  if (!values.length && !/\bdouble\b/.test(body)) return;
  const target = body.match(
    /\b(?:of (?:the )?|for the )([a-z -]+?)(?: cost| in total|$)/,
  )?.[1];
  const cap = pricing
    ? parsePrice(pricing[0].replace(/^for /, "budget "))
    : undefined;
  const op = /\bdouble\b/.test(body)
    ? "double"
    : /\b(?:remove|fewer|less|take off)\b/.test(body)
      ? "remove"
      : /\b(?:more|extra|add|added)\b/.test(body)
        ? "add"
        : "set";
  const count = op === "double" ? 2 : parsePeople("for " + values[0]);
  if (values.length > 1 || /\d[./]\d|-\d/.test(body))
    return simulation.parse({ operation: "ask", portions: 0 });
  const result = simulation.safeParse({
    operation: op,
    portions: count,
    cap,
    target,
  });
  return result.success
    ? result.data
    : simulation.parse({ operation: "ask", portions: 0 });
}
export function quote(
  cart: any,
  plan: z.infer<typeof simulation>,
  emit: (e: any) => void,
) {
  const ask = (s: string) => {
    emit({ decision: "clarify" });
    return s;
  };
  if (!cart.lines.length) return ask("Which dish should I price first?");
  if (cart.split || cart.groupLocked !== undefined || cart.hold)
    return "Please resolve the hold or finish the shared or split meal before comparing personal portions. Nothing changed.";
  if (plan.operation === "current") {
    const ceiling = plan.cap ?? cart.limits.cap;
    const room = ceiling - cart.total;
    emit({ decision: "quote" });
    return (
      (room < 0 ? "No. " : "Yes. ") +
      "Your cart is ₹" +
      cart.total +
      (room === 0
        ? ", exactly at"
        : ", ₹" + Math.abs(room) + (room < 0 ? " over" : " below")) +
      " the ₹" +
      ceiling +
      " maximum. Your saved cart limit is still ₹" +
      cart.limits.cap +
      ". The simulation adds no delivery fee."
    );
  }
  const line = plan.target
    ? findLine(cart.lines, plan.target)
    : cart.lines.length === 1
      ? cart.lines[0]
      : undefined;
  if (!line)
    return ask(
      "Which cart item should I price? Try ‘How much for two of the first one?’",
    );
  if (plan.operation === "second" && line.quantity !== 1)
    return ask(
      "There are already " +
        line.quantity +
        " portions. How many should I price in total?",
    );
  const n =
    plan.operation === "double"
      ? line.quantity * 2
      : plan.operation === "add"
        ? line.quantity + plan.portions
        : plan.operation === "remove"
          ? line.quantity - plan.portions
          : plan.portions;
  if (plan.operation === "ask" || n < 0 || n > 100)
    return ask("How many portions should I price in total (0–100)?");
  const other = cart.total - line.quantity * line.price,
    total = other + n * line.price;
  const cap = Math.min(cart.limits.cap, plan.cap ?? Infinity);
  const affordable = Math.min(100, Math.floor((cap - other) / line.price));
  const eta = Math.max(
    0,
    ...cart.lines.filter((d) => d.id !== line.id || n > 0).map((d) => d.eta),
  );
  const balance = cap - total;
  const fit =
    balance >= 0
      ? "₹" + balance + " left"
      : "₹" +
        -balance +
        " over" +
        (affordable > 0
          ? ". " +
            affordable +
            " would fit at ₹" +
            (other + affordable * line.price)
          : ". No portion fits that limit");
  emit({
    estimate: {
      name: line.name,
      quantity: n,
      total,
      cap,
      eta,
      current: cart.total,
    },
    decision: "quote",
  });
  return (
    n +
    " × " +
    line.name +
    " would bring the cart to ₹" +
    total +
    (plan.operation === "second"
      ? " (₹" + (total - cart.total) + " more)"
      : "") +
    " • " +
    eta +
    " min. " +
    fit +
    " against ₹" +
    cap +
    ". Your cart is unchanged at ₹" +
    cart.total +
    "."
  );
}
