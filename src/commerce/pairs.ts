import { z } from "zod";
const request = z.object({
  query: z.string().trim().min(1).max(100),
  quantity: z.number().int().min(1).max(100),
});
export const pairRequest = z.array(request).length(2);

// The candidates have passed the ordinary profile, open, time and user filters.
// Only enumerate pairs at a single restaurant. Keep three distinct optima.
export function comparePair(first: any[], second: any[], cap: number) {
  const byVenue = new Map<string, any[]>();
  for (const b of second) {
    const rows = byVenue.get(b.restaurant_id) ?? [];
    rows.push(b);
    byVenue.set(b.restaurant_id, rows);
  }
  let pairs = 0,
    count = 0,
    min = Infinity;
  const best = new Map<string, any>();
  for (const a of first) {
    for (const b of byVenue.get(a.restaurant_id) ?? []) {
      if (a.id === b.id) continue;
      pairs++;
      const total = a.total + b.total;
      min = Math.min(min, total);
      if (total > cap) continue;
      count++;
      const eta = Math.max(a.eta, b.eta),
        rating = (a.rating + b.rating) / 2;
      const choice = {
        lines: [a, b],
        quantity: a.quantity + b.quantity,
        total,
        remaining: cap - total,
        eta,
        rating,
        split: false,
      };
      for (const [key, score] of [
        ["Lowest price", total],
        ["Fastest", eta],
        ["Top rated", -rating],
      ] as const) {
        const old = best.get(key);
        if (
          !old ||
          score < old.score ||
          (score === old.score && total < old.choice.total)
        )
          best.set(key, { score, choice });
      }
    }
  }
  const meals: any[] = [];
  for (const [label, { choice }] of best) {
    const same = meals.find((m) => m.lines === choice.lines);
    if (same) same.labels.push(label);
    else meals.push({ ...choice, labels: [label] });
  }
  return {
    count,
    dishes: [],
    meals,
    meal_stats: { pairs, cap, minimum: pairs ? min : null },
    explanation: !pairs
      ? "I couldn't find both dishes together at one open restaurant within your limits."
      : !count
        ? "The cheapest combination is ₹" +
          min +
          ", above the ₹" +
          cap +
          " limit."
        : "",
  };
}
