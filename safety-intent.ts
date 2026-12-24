import { z } from "zod";
import { encode, semantic } from "./rank.js";
import { exclusions, mentionedAllergens } from "./restrictions.js";

const interpretations = z.object({
  action: z.enum(["ask", "hold"]),
  tags: z.array(z.string()),
  reason: z.enum([
    "ingredient_question",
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
  const detected = exclusions(text);
  if (detected.tags.length || detected.unknown) return;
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
    return;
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
    tags: semanticWarning ? tags : [],
    reason: semanticWarning ? "semantic_warning" : "unclear_limit",
  });
}
export async function verifySafety(
  t: string,
  unknown: boolean,
  call: (name: string, args?: any) => Promise<any>,
  emit: (e: any) => void,
) {
  const plan = await safetyIntent(t, unknown, emit);
  if (!plan) return;
  const cart = await call("view_cart");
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
