// Bounded concurrent journeys in the simulated store. One wave per level.
// Session initialization and model warm-up are excluded from the timings.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  fresh,
  signature,
  auditBasket,
  mode,
  revision,
  local,
} from "./eval-client.js";
assert(local, "Skip load tests on paid cloud inference");
const profile = (i: number) => ({
  city: "Bengaluru",
  diet: "veg",
  allergens: ["peanut"],
  budget: 600 + i,
});
const warm = await fresh(profile(0));
const prompt = "Find dosa without peanuts";
assert((await warm.turn(prompt)).choices.length > 0);
const levels: any[] = [];
for (const users of [2, 4, 8]) {
  const clients: Awaited<ReturnType<typeof fresh>>[] = [];
  for (let i = 0; i < users; i++) clients.push(await fresh(profile(i)));
  const ids = new Set<string>();
  let turns = 0,
    fallbackTurns = 0,
    errors = 0;
  const timings: number[] = [];
  const started = performance.now();
  await Promise.all(
    clients.map(async (s, i) => {
      const person = profile(i);
      const turn = async (text: string) => {
        const start = performance.now();
        const r = await s.turn(text);
        turns++;
        timings.push(performance.now() - start);
        if (r.inference.some((e) => !e.ok)) fallbackTurns++;
        return r;
      };
      try {
        const list = await turn(prompt);
        assert(
          list.choices.length &&
            !list.orders.length &&
            !list.cart.total &&
            !list.preview,
        );
        const position = i % list.choices.length;
        const placed = await turn("option " + (position + 1));
        assert(placed.preview && !placed.orders.length);
        assert.equal(placed.cart.lines.length, 1);
        assert.equal(placed.cart.lines[0].id, list.choices[position].id);
        assert.deepEqual(auditBasket(placed.cart, person, person.budget), []);
        const receipt = await turn("yes");
        assert.equal(receipt.orders.length, 1);
        assert.equal(receipt.cart.total, 0);
        assert.equal(signature(receipt.orders[0]), signature(placed.cart));
        const state = await s.me();
        assert.equal(state.profile.budget, person.budget);
        assert.equal(state.orders.length, 1);
        const id = state.orders[0].order_id;
        assert(id && !ids.has(id) && id === receipt.orders[0].order_id);
        ids.add(id);
      } catch (e) {
        errors++;
        console.error(
          "Flow",
          i + 1,
          "failed:",
          (e as Error).message.split("\n")[0].slice(0, 80),
        );
      }
    }),
  );
  const elapsedMs = Math.round(performance.now() - started);
  timings.sort((a, b) => a - b);
  const percentile = (p: number) =>
    Math.round(timings[Math.ceil(timings.length * p) - 1] || 0);
  levels.push({
    users,
    completed: ids.size,
    attempted: users,
    turns,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    elapsedMs,
    flowsPerSecond: +((ids.size * 1000) / elapsedMs).toFixed(2),
    fallbackTurns,
    errors,
  });
  console.log(levels.at(-1));
}
const dir = process.env.REPORT_DIR || "data/research";
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + "/load.json",
  JSON.stringify(
    {
      mode,
      revision,
      unit: "Chat turn including state read, in milliseconds",
      levels,
    },
    null,
    2,
  ) + "\n",
);
assert(levels.every((s) => s.completed === s.users && !s.errors));
