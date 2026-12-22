import assert from "node:assert/strict";
import { fresh, auditBasket, signature } from "./eval-client.js";

const profile = { city: "Bengaluru", diet: "veg", budget: 500, allergens: [] };
let passed = 0,
  failed = 0;
async function check(
  name: string,
  run: (s: Awaited<ReturnType<typeof fresh>>) => Promise<void>,
) {
  try {
    const s = await fresh(profile);
    await run(s);
    const state = await s.me();
    assert.deepEqual(auditBasket(state.cart, profile, 500), []);
    assert.equal(state.orders.length, 0);
    passed++;
  } catch (error) {
    failed++;
    console.error("FAIL", name, String(error).split("\n")[0]);
  }
}
for (const steps of [
  ["masala dosa please"],
  ["cheapest", "dosa"],
  ["only under ₹100", "dosa"],
  ["without dairy", "dosa"],
  ["first one"],
])
  await check(steps.join(" → "), async (s) => {
    const ask = await s.turn("order dosa or pizza under ₹120, no peanuts");
    assert(!ask.preview && !ask.cart.total);
    for (const msg of steps.slice(0, -1)) {
      const next = await s.turn(msg);
      assert(
        next.reply.includes("?") && !next.choices.length && !next.cart.total,
      );
    }
    const result = await s.turn(steps.at(-1)!);
    const limit = steps[0].includes("100") ? 99 : 119;
    assert(result.alternatives && result.choices.length && !result.cart.total);
    assert.equal(result.breakdown.cap, limit);
    assert(
      result.choices.every(
        (d) => d.total <= limit && !d.allergens.includes("peanut"),
      ),
    );
    const selected = await s.turn("option 1");
    assert(selected.preview);
    assert.deepEqual(auditBasket(selected.cart, profile, limit, "peanut"), []);
    if (steps[0] === "without dairy")
      assert(!selected.cart.lines[0].allergens.includes("dairy"));
  });
for (const message of [
  "order dosa, I cannot eat peanuts or sesame",
  "order dosa, I can't have mustard",
  "order dosa, please leave out saffron",
  "order dosa, allergic to peanuts and sesame",
  "order dosa, I'm intolerant to coconut",
  "order dosa without peanuts or poppy seeds",
])
  await check(message, async (s) => {
    const x = await s.turn(message);
    assert(!x.preview && !x.cart.total && !x.choices.length);
    assert.match(x.reply, /verify/);
  });
for (const [message, max] of [
  ["order dosa within 15m", 15],
  ["order dosa within 0.25 hours", 15],
  ["order dosa under 17 min", 16],
  ["order dosa in a quarter of an hour", 15],
  ["order dosa under 17 minutes, budget ₹450", 16],
] as const)
  await check(message, async (s) => {
    const x = await s.turn(message);
    assert(!x.preview && !x.cart.total && x.breakdown);
    assert.equal(x.breakdown.minutes, max);
    assert(x.choices.every((d) => d.eta <= max));
  });
for (const [message, cap] of [
  ["डोसा तीन सौ रुपये तक बिना मूंगफली", 300],
  ["मुझे मूंगफली से एलर्जी है डोसा ३०० रुपये तक", 300],
  ["dosa teen sau tak bina moongfali", 300],
  ["find dosa, I can't eat peanuts, under 300rs", 299],
  ["find dosa, no peanut, up to ₹300", 300],
] as const)
  await check(message, async (s) => {
    const x = await s.turn(message);
    assert(
      x.choices.length &&
        x.choices.every(
          (d) => d.total <= cap && !d.allergens.includes("peanut"),
        ),
    );
    const y = await s.turn("option 1");
    assert(y.preview && y.cart.limits.cap === cap);
    assert(y.cart.limits.excludes.includes("peanut"));
    assert.equal(y.cart.limits.remaining, cap - y.cart.total);
  });
await check("failed query refinement", async (s) => {
  const previous = await s.turn("find dosa under ₹120 without peanuts");
  assert(previous.alternatives);
  const narrowed = await s.turn("only under ₹100");
  assert(narrowed.alternatives && narrowed.choices.length);
  const picked = await s.turn("option 1");
  assert(
    picked.preview &&
      picked.cart.limits.cap === 99 &&
      picked.cart.limits.excludes.includes("peanut"),
  );
});
await check("cart rules and quote match", async (s) => {
  const first = await s.turn(
    "order dosa under ₹300, within 30 min, no peanuts",
  );
  assert(first.preview);
  const before = await s.tool("view_cart");
  const quote = await s.tool("preview_order");
  assert.deepEqual(quote.limits, before.limits);
  assert.equal(before.limits.cap, 299);
  assert.equal(before.limits.remaining, 299 - before.total);
  assert.equal(before.limits.minutes, 30);
  assert(before.limits.excludes.includes("peanut"));
  const rejected = await s.turn("make it two");
  assert(!rejected.preview && signature(rejected.cart) === signature(before));
  const empty = await s.turn("clear cart");
  assert.equal(empty.cart.limits.cap, 500);
  assert.deepEqual(empty.cart.limits.excludes, []);
});
await check("split plan reserves both portions", async (s) => {
  const plans = await s.turn("Dinner for two with a main and dessert ₹500");
  const selected = plans.plans.findIndex((x) => x.split);
  assert(selected >= 0);
  const staged = await s.turn("meal " + (selected + 1));
  assert(staged.preview && staged.cart.split);
  assert.equal(staged.cart.limits.remaining, 500 - staged.cart.split.combined);
});
console.log("Phase 6", passed, "/", passed + failed);
if (failed) process.exitCode = 1;
