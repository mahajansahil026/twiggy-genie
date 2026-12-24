import { descriptions } from "./understanding.js";
import { catalogueQuery } from "./interpret.js";
import { z } from "zod";
import { encode, semantic } from "./rank.js";
import { exclusions, mentionedAllergens } from "./restrictions.js";

const interpretations = z.object({
  action: z.enum(["ask", "hold"]),
  tags: z.array(z.string()),
  reason: z.enum([
    "ingredient_question",
    "clarify_allergen",
    "unclear_limit",
    "semantic_warning",
    "unknown_language",
  ]),
});
const contrasts = [
  "I have a reaction to dairy and it is unsafe for me",
  "I must avoid this ingredient as I am allergic",
  "Please make sure my food contains absolutely none of that",
  "Find a dish made with this ingredient",
  "I would like a milk based dessert",
  "Show the price or rating of this dish",
];
let examples: Promise<number[][]> | undefined;
const questions = new Map<
  string,
  { tags: string[]; version: number; expires: number }
>();
export function forgetSafety(session: string) {
  questions.delete(session);
}

// Only use our own descriptor vocabulary, never text from a restaurant.
const foodWords = new Set(
  [
    ...Object.keys(descriptions),
    ...Object.values(descriptions).flat(),
    "sweets dipped rose flat chenna floating cold scallions dairy based",
  ]
    .join(" ")
    .toLowerCase()
    .split(/[ -]+/),
);
// Positive evidence needs to account for the entire mention. A dish word
// somewhere in a longer, unexplained warning isn't enough to permit an edit.
function foodReference(text: string) {
  const food = text
    .replace(
      /^(?:please )?(?:order|find|show|i want|i fancy|i'd love|get|add|what are those)(?: me)? /,
      "",
    )
    .replace(/^(?:a couple of|a|an|one|two|three|\d+) /, "")
    .replace(
      / (?:under|below|within|up to|at most) (?:₹|rs\.? )?\d+(?: rupees)?$/,
      "",
    )
    .replace(/ please$/, "");
  if (food === catalogueQuery(food)) return true;
  // Existing descriptive searches may name the ingredient without a dish ID.
  return (
    /\b(?:rice|sweets?|dessert|discs|dumplings|curry|ice cream)\b/.test(food) &&
    food.split(/[ -]+/).every((word) => foodWords.has(word))
  );
}
// Resolve only uncertain references to known ingredients. A learned warning
// can request clarification or pause checkout. It can never grant eligibility.
export async function safetyIntent(
  text: string,
  unknown: boolean,
  emit: (x: any) => void,
) {
  const tags = mentionedAllergens(text);
  if (
    unknown &&
    /\b(?:allerg\w*|avoid|nahi|without|bina|no|intoleran\w*)\b/.test(text)
  )
    return interpretations.parse({
      action: "hold",
      tags: [],
      reason: "unknown_language",
    });
  if (!tags.length) return;
  if (unknown)
    return interpretations.parse({
      action: "hold",
      tags,
      reason: "clarify_allergen",
    });
  const detected = exclusions(text);
  if (detected.unknown || detected.tags.length) return;
  if (
    /^(?:does|do|is|are|can you (?:check|tell))\b.*\b(?:contain|include|have|made with|any|in (?:it|this|my))\b/.test(
      text,
    )
  )
    return interpretations.parse({
      action: "ask",
      tags,
      reason: "ingredient_question",
    });
  if (
    !/\b(?:risk|risky|reaction|react|against|issues?|problem|sick|sickness|trigger\w*|harm\w*|intoleran\w*|suffer|sensitive|hurts?|upsets?|stomach|doctor|unwell|can't|cannot|mustn't|adverse|uncomfortable|handle|restricted|danger\w*|hospital|hives)\b/.test(
      text,
    )
  )
    return foodReference(text)
      ? undefined
      : interpretations.parse({
          action: "hold",
          tags,
          reason: "clarify_allergen",
        });
  let semanticWarning = false;
  if (semantic) {
    const start = Date.now();
    try {
      const vectors = await (examples ??= encode(contrasts).catch((e) => {
        examples = undefined;
        throw e;
      }));
      const [q] = await encode([text]);
      const scores = vectors.map((v) => v.reduce((s, f, i) => s + f * q[i], 0));
      const margin =
        Math.max(...scores.slice(0, 3)) - Math.max(...scores.slice(3));
      semanticWarning = margin > 0.08;
      emit({
        inference: "MiniLM restriction",
        ms: Date.now() - start,
        ok: true,
        margin: +margin.toFixed(3),
      });
    } catch {
      emit({
        inference: "MiniLM restriction",
        ms: Date.now() - start,
        ok: false,
      });
    }
  }
  return interpretations.parse({
    action: "hold",
    tags,
    reason: semanticWarning ? "semantic_warning" : "unclear_limit",
  });
}
export async function verifySafety(
  t: string,
  unknown: boolean,
  call: (name: string, args?: any) => Promise<any>,
  emit: (e: any) => void,
  session: string,
  tentative: boolean,
) {
  const previous = questions.get(session);
  questions.delete(session);
  // A one-turn answer is exclusively a restriction, never purchase consent.
  if (previous && !tentative && /^(?:yes|haan|han|ha|yes please)$/.test(t)) {
    if (previous.expires < Date.now())
      return "Please specify the exclusions again. Checkout remains paused.";
    const updated = await call("add_to_cart", {
      operation: "restrict",
      allergens: previous.tags,
      expected_version: previous.version,
    });
    return updated.hold
      ? "Checkout paused. " + updated.hold.message
      : "Excluded " +
          previous.tags.join(" and ") +
          ". Review your cart before ordering.";
  }
  const plan = await safetyIntent(t, unknown, emit);
  if (!plan) return;
  const cart = await call("view_cart");
  if (plan.reason === "clarify_allergen" || plan.reason === "unclear_limit") {
    const updated = await call("add_to_cart", {
      operation: "restrict",
      clarify_allergens: plan.tags,
      // Earlier risk detection requires a reset even if a tag is confirmed.
      unverified_exclusion: plan.reason === "unclear_limit" || undefined,
      expected_version: cart.version,
    });
    questions.set(session, {
      tags: plan.tags,
      version: updated.version,
      expires: Date.now() + 120000,
    });
    emit({ decision: "clarify" });
    return (
      "Checkout paused. Should I exclude " +
      plan.tags.map((t) => t.replace("_", " ")).join(" and ") +
      "? Say yes to exclude, or clear the cart to start over."
    );
  }
  if (plan.action === "ask") {
    if (!cart.lines.length)
      return "Which dish should I check for that ingredient?";
    await call("add_to_cart", { operation: "dismiss_preview" });
    const matches = cart.lines.filter((d) =>
      d.allergens.some((a) => plan.tags.includes(a)),
    );
    return (
      (matches.length
        ? "The catalogue lists " +
          plan.tags.join(" or ") +
          " for " +
          matches.map((d) => d.name).join(", ") +
          "."
        : "I found no matching tag on these items. This cannot verify cross-contact.") +
      " To update your order, say “avoid " +
      plan.tags.map((a) => a.replace("_", " ")).join(" and ") +
      "”."
    );
  }
  await call("add_to_cart", {
    operation: "restrict",
    unverified_exclusion: true,
    allergens: plan.tags,
    expected_version: cart.version,
  });
  return (
    "Checkout paused. I couldn't verify your ingredient restriction" +
    (plan.tags.length ? " involving " + plan.tags.join(", ") : "") +
    ". Clear this cart and specify your exclusions before choosing a dish."
  );
}
