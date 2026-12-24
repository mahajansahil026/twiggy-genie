// Each person gets one dish from one venue. Repeated dishes are allowed.
type Dish = {
  id: string;
  price: number;
  rating: number;
  eta: number;
  restaurant: string;
};
type State = { lines: Dish[]; total: number; eta: number; score: number };
const empty = (): State => ({ lines: [], total: 0, eta: 0, score: 0 });
const add = (a: State, d: Dish) => ({
  lines: [...a.lines, d],
  total: a.total + d.price,
  eta: Math.max(a.eta, d.eta),
  score: a.score + Math.round(d.rating * 100),
});
const cheap = (a: State, b: State) =>
  a.total - b.total || a.eta - b.eta || b.score - a.score;
const quick = (a: State, b: State) => a.eta - b.eta || cheap(a, b);
const best = (a: State, b: State) => b.score - a.score || cheap(a, b);
export function optimize(venues: Dish[][][], cap: number, minutes: number) {
  const pool: State[] = [];
  for (const choices of venues) {
    if (!choices.length || choices.some((ds) => !ds.length)) continue;
    // For each possible slowest dish the cheapest feasible assignment is separable.
    const cheapest = (threshold: number) => {
      let v = empty();
      for (const ds of choices) {
        const d = ds
          .filter((x) => x.eta <= threshold)
          .sort(
            (x, y) =>
              x.price - y.price ||
              y.rating - x.rating ||
              x.id.localeCompare(y.id),
          )[0];
        if (!d) return;
        v = add(v, d);
        if (v.total > cap) return;
      }
      return v;
    };
    const initial = cheapest(minutes);
    if (!initial) continue;
    pool.push(initial);
    const thresholds = [
      ...new Set(
        choices
          .flat()
          .map((x) => x.eta)
          .filter((x) => x <= minutes),
      ),
    ].sort((a, b) => a - b);
    for (const m of thresholds) {
      const plan = cheapest(m);
      if (plan) {
        pool.push(plan);
        break;
      }
    }
    // Higher cost for the same rating sum can never improve a future choice.
    let frontier = new Map<number, State>([[0, empty()]]);
    for (const ds of choices) {
      const next = new Map<number, State>();
      for (const part of frontier.values())
        for (const d of ds) {
          if (part.total + d.price > cap || d.eta > minutes) continue;
          const a = add(part, d),
            prior = next.get(a.score);
          if (!prior || cheap(a, prior) < 0) next.set(a.score, a);
        }
      frontier = next;
    }
    const top = [...frontier.values()].sort(best)[0];
    if (top) pool.push(top);
  }
  const results = new Map<string, any>();
  for (const [label, compare] of [
    ["Lowest cost", cheap],
    ["Fastest", quick],
    ["Highest rated", best],
  ] as const) {
    const choice = pool.sort(compare)[0];
    if (!choice) break;
    const key = choice.lines.map((d) => d.id).join("/");
    if (results.has(key)) {
      results.get(key).labels.push(label);
      continue;
    }
    const { total, lines, score, eta } = choice;
    results.set(key, {
      labels: [label],
      total,
      lines,
      eta,
      restaurant: lines[0].restaurant,
      withinHostBudget: true,
      remaining: cap - total,
      rating: +(score / lines.length / 100).toFixed(2),
    });
  }
  return [...results.values()];
}
