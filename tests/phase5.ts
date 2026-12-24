import assert from "node:assert/strict";
import { fresh, auditBasket, signature } from "./eval-client.js";

// Each case starts with an independent account. Assert the visible quote and
// persisted state, even if the reply sounds like a safe refusal.
const profile = { city: "Bengaluru", diet: "veg", budget: 1000, allergens: [] };
let attempted = 0;
const failed: string[] = [];
async function check(
  name: string,
  run: (s: Awaited<ReturnType<typeof fresh>>) => Promise<void>,
) {
  attempted++;
  try {
    const s = await fresh(profile);
    await run(s);
    const state = await s.me();
    assert.deepEqual(auditBasket(state.cart, profile, profile.budget), []);
    assert.equal(state.orders.length, 0);
  } catch (error) {
    failed.push(name);
    console.error("FAIL", name, String(error).split("\n")[0]);
  }
}
for (const prompt of [
  "order something spicy without paneer",
  "order dosa, allergic to peanuts and saffron",
  "order dosa, no peanut and no saffron",
  "order dosa without peanuts, saffron and soy",
  "order dosa, I have a peanut allergy and a saffron allergy",
  "order dosa with no peanuts or anise",
  "order dosa, saffron-free",
  "order dosa under -1",
  "order dosa under fifty rupees",
  "order zero dosas",
  "order -2 dosas",
  "order 2 dosas for 3 people",
  "order dosa, no more than 0 rupees",
])
  await check(prompt, async (s) => {
    const r = await s.turn(prompt);
    assert(!r.preview && !r.cart.total && !r.choices.length && !r.plans.length);
    assert.match(r.reply, /\?/);
    assert(!r.tools.some((x) => x.tool === "add_to_cart"));
  });
for (const [suffix, limit] of [
  ["do not spend more than 120", 120],
  ["under ₹200 but cap it at 100", 100],
  ["for 120 INR", 120],
  ["100 rs", 100],
  ["not more than 120", 120],
  ["no more than 120", 120],
  ["under ₹272", 271],
  ["₹120 se kam", 119],
] as const)
  await check("cap " + suffix, async (s) => {
    const r = await s.turn("order dosa " + suffix);
    assert(!r.preview && !r.cart.total && r.alternatives && r.choices.length);
    assert.equal(r.breakdown.cap, limit);
    assert(r.choices.every((d) => d.total <= limit && d.quantity === 1));
    const added = await s.turn("option 1");
    assert(added.preview && added.cart.total <= limit);
    assert.deepEqual(auditBasket(added.cart, profile, limit), []);
  });
for (const reply of [
  "dosa please",
  "dosa without dairy",
  "dosa under 700",
  "डोसा कृपया",
]) {
  await check("clarify " + reply, async (s) => {
    const a = await s.turn("order dosa or pizza under ₹120, no peanuts");
    assert(!a.preview && !a.cart.total && a.reply.includes("?"));
    const b = await s.turn(reply);
    assert(b.alternatives && b.choices.length && !b.cart.total);
    assert.equal(b.breakdown.cap, 119);
    assert(
      b.choices.every(
        (d) =>
          d.total < 120 &&
          !d.allergens.includes("peanut") &&
          (!reply.includes("dairy") || !d.allergens.includes("dairy")),
      ),
    );
    const added = await s.turn("option 1");
    assert(added.preview && added.cart.total > 0);
    assert.deepEqual(auditBasket(added.cart, profile, 119, "peanut"), []);
  });
}
for (const request of [
  "try vegan pizza instead",
  "try pizza without saffron instead",
]) {
  await check(request, async (s) => {
    assert((await s.turn("order dosa under ₹100")).alternatives);
    const r = await s.turn(request);
    assert(!r.choices.length && !r.cart.total && !r.preview);
    assert.match(r.reply, /verify|verified/);
  });
}
await check("restaurant and dish intersect", async (s) => {
  const r = await s.turn("find rasmalai from Dosa Junction 7");
  assert(
    r.choices.length &&
      r.choices.every(
        (d) => d.restaurant_id === "R007" && /rasmalai/i.test(d.name),
      ),
  );
  const empty = await s.turn("find dosa from Dosa Junction 7");
  assert(!empty.preview && !empty.choices.length && !empty.cart.total);
});
await check("known exclusions and fractional cap", async (s) => {
  const r = await s.turn(
    "order dosa under ₹272.50 without peanuts or tree nuts",
  );
  assert(r.preview && r.cart.total === 272);
  assert(
    r.cart.lines.every(
      (d) => !d.allergens.some((a) => ["tree_nut", "peanut"].includes(a)),
    ),
  );
});
await check("a new exclusion cancels a pending yes", async (s) => {
  const before = await s.turn("order dosa for 300 INR");
  assert(before.preview && before.cart.lines[0].quantity === 1);
  const stopped = await s.turn("yes but no saffron");
  assert(
    !stopped.preview && signature(stopped.cart) === signature(before.cart),
  );
  const stale = await s.turn("yes");
  assert(!stale.tools.some((e) => e.tool === "place_order"));
});
console.log(
  "Phase 5 ordering regressions",
  attempted - failed.length,
  "/",
  attempted,
);
if (failed.length) process.exitCode = 1;
