import { parsePrice, parseMinutes, parsePeople } from "./recovery.js";
import { exclusions } from "./restrictions.js";
// A read-only group request must name all diners. Never loosen the host profile.
export function groupRequest(t: string) {
  const match = t.match(
    /\b(?:group of|we are|there are|meal for|table for|for)\s+(two|three|four|five|six|seven|eight|[2-8])(?: of us| people| friends| diners)?\b/,
  );
  if (
    !match ||
    !/\b(?:group|friends|people|diners|of us|we are)\b/.test(t) ||
    !/\b(?:jain|veg|vegetarian|chicken|eggetarian|nonveg)\b/.test(t)
  )
    return;
  const count = parsePeople("for " + match[1]);
  const rows: any[] = [];
  const budget = parsePrice(t),
    max_eta_minutes = parseMinutes(t);
  const { tags, unknown } = exclusions(t);
  const ask =
    "Which diet does each diner need? Use Group to specify individual limits and allergies.";
  if (
    unknown ||
    !budget ||
    budget <= 0 ||
    max_eta_minutes === 0 ||
    /\b(?:vegan|each|per person|except|no chicken|without chicken|not|or)\b/.test(
      t,
    )
  )
    return { ask };
  for (const m of t
    .slice(match.index! + match[0].length)
    .matchAll(
      /\b(one|two|three|four|five|six|seven|eight|[1-8])\s+(?:(?:is|are|eats?|wants?|needs?)\s+)?(vegetarian|veg|jain|non[- ]?veg|eggetarian|chicken)s?\b/g,
    )) {
    const n = parsePeople("for " + m[1])!;
    const diet = m[2].startsWith("veg")
      ? "veg"
      : m[2] === "jain"
        ? "jain"
        : m[2] === "eggetarian"
          ? "eggetarian"
          : "nonveg";
    for (let i = 0; i < n; i++)
      rows.push({ diet, chicken: m[2] === "chicken", budget, allergens: tags });
  }
  if (rows.length !== count) return { ask };
  const [host, ...friends] = rows;
  return {
    args: {
      friends,
      host_chicken: host.chicken,
      host_diet: host.diet,
      allergens: tags,
      max_price: budget,
      max_eta_minutes,
    },
  };
}
