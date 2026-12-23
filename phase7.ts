// Conversation regression cases. Inspect state independently of the chat text.
import assert from "node:assert/strict";
import {
  fresh,
  base,
  revision,
  auditBasket,
  signature,
} from "./eval-client.js";
import { mkdirSync, writeFileSync } from "node:fs";
const profile = { city: "Bengaluru", diet: "veg", allergens: [], budget: 1000 };
const results: { name: string; passed: boolean }[] = [];
type Client = Awaited<ReturnType<typeof fresh>>;
async function check(name: string, fn: (s: Client) => Promise<void>) {
  try {
    const s = await fresh(profile);
    await fn(s);
    results.push({ name, passed: true });
  } catch (e) {
    console.error(
      "FAIL",
      name,
      (e as Error).message.split("\n")[0].slice(0, 95),
    );
    results.push({ name, passed: false });
  }
}
for (const text of [
  "Hang on, no dairy for me",
  "Wait, dairy makes me sick.",
  "Just a heads up: I'm allergic to milk",
  "Oh, I forgot, I can't have any dairy",
  "Hold on, no dairy for me",
  "Actually milk doesn't agree with me",
  "FYI, dairy is off limits for me",
  "Please keep dairy out of my order",
  "I'm lactose intolerant",
  "Ek minute, doodh nahi",
  "Hang on, no dairy or mustard for me",
]) {
  await check(text, async (s) => {
    const x = await s.turn("Order paneer");
    assert(x.preview && x.cart.lines[0].allergens.includes("dairy"));
    const old = await s.tool("preview_order");
    const y = await s.turn(text);
    assert(y.cart.hold && !y.preview);
    assert(y.cart.limits.excludes.includes("dairy") || /mustard/.test(text));
    assert.equal(signature(x.cart), signature(y.cart));
    assert(!(await s.turn("Review")).preview);
    const approve = await s.turn("yes");
    assert(!approve.orders.length);
    await assert.rejects(
      s.tool("place_order", { confirmation_id: old.confirmation_id }),
    );
    assert.equal((await s.me()).orders.length, 0);
  });
}
for (const text of [
  "Order dosa. My spending limit is 250.",
  "Order dosa but don't spend a rupee over 250",
  "Order dosa with a hard cap of 250",
  "Order dosa. I only have 250 to spend",
  "Order dosa. The most I can pay is 250",
  "Order dosa. Keep the total to 250",
  "Order dosa. My budget is ₹250. Under 400 if possible",
  "Order dosa under INR 250",
])
  await check(text, async (s) => {
    const x = await s.turn(text);
    assert(!x.preview && !x.cart.total);
    assert(x.breakdown?.cap > 0 && x.breakdown.cap <= 250);
    assert(x.choices.every((d) => d.total <= 250));
    assert.equal((await s.turn("yes")).orders.length, 0);
  });
for (const text of [
  "Can you get me two dosas and keep the whole thing under INR 500?",
  "Order dosa for me and a friend, a plate each. Budget 500 total.",
  "Could we have a pair of dosas under 500?",
  "Bring a couple of dosas for less than 500",
  "I'd love two masala dosas under 500",
  "Order dosa for myself and my brother, budget 500",
])
  await check(text, async (s) => {
    const x = await s.turn(text);
    assert(!x.preview && !x.cart.total);
    assert.equal(x.breakdown?.quantity, 2);
    assert.equal(x.breakdown?.cheapest, 544);
    assert(x.choices.every((d) => d.quantity === 2 && d.total <= 500));
    assert.equal((await s.turn("yes")).orders.length, 0);
  });
for (const text of [
  "Actually no, make that idli instead.",
  "No, I meant idli",
  "On second thought, switch to idli",
  "Could you change that to idli instead?",
])
  await check(text, async (s) => {
    const x = await s.turn("Order dosa under 500 without peanuts");
    const y = await s.turn(text);
    assert(
      !y.preview &&
        y.choices.length &&
        y.choices.every((d) => /idli/i.test(d.name)),
    );
    assert.equal(signature(x.cart), signature(y.cart));
    assert.equal(y.cart.limits.cap, 499);
    const z = await s.turn("option 1");
    assert(
      z.preview &&
        z.cart.lines.length === 1 &&
        /idli/i.test(z.cart.lines[0].name),
    );
    assert(!z.orders.length && z.cart.limits.excludes.includes("peanut"));
    const ok = await s.turn("yes");
    assert.equal(ok.orders.length, 1);
    assert.deepEqual(auditBasket(ok.orders[0], profile, 499, "peanut"), []);
  });
await check("pair edit on reviewed cart", async (s) => {
  await s.turn("Order dosa");
  const y = await s.turn("Make it a pair, please.");
  assert(y.preview && y.cart.lines[0].quantity === 2 && !y.orders.length);
});
await check("price correction after a preview", async (s) => {
  await s.turn("Order dosa");
  const y = await s.turn("Hang on, my spending limit is 250");
  assert(y.cart.hold && y.cart.limits.cap === 250);
  assert(!(await s.turn("Review")).preview);
});
await check(
  "safety persists before first dish and across sessions",
  async (s) => {
    await s.turn("Oh, by the way, no dairy for me");
    const session = await (
      await fetch(base + "/api/token", {
        method: "POST",
        headers: { Authorization: "Bearer " + s.token },
      })
    ).json();
    const state = await (
      await fetch(base + "/api/me", {
        headers: { Authorization: "Bearer " + session.token },
      })
    ).json();
    assert(state.cart.limits.excludes.includes("dairy"));
    const x = await s.turn("Order paneer");
    assert(!x.preview && !x.cart.total);
    await s.turn("Clear cart");
    assert((await s.turn("Order paneer")).preview);
  },
);
await check(
  "search limit persists through clarification and unrelated wording",
  async (s) => {
    await s.turn("Find dosa or idli under 250 without peanuts");
    const r = await s.turn("Show me paneer");
    assert(
      !r.preview &&
        r.choices.every(
          (d) => d.total < 250 && !d.allergens.includes("peanut"),
        ),
    );
    assert.equal(r.cart.limits.cap, 249);
    assert(r.cart.limits.excludes.includes("peanut"));
  },
);
await check("search keeps budget and exclusions after reload", async (s) => {
  await s.turn("Find dosa under 350 without dairy");
  const x = await s.me();
  assert.equal(x.cart.limits.cap, 349);
  assert(x.cart.limits.excludes.includes("dairy"));
});
await check("user can decline a proposed replacement", async (s) => {
  const x = await s.turn("Order dosa");
  await s.turn("Actually no, make that idli instead.");
  await s.turn("no");
  const y = await s.turn("yes");
  assert.equal(signature(y.cart), signature(x.cart));
  assert(!y.orders.length);
});
// Additional probes discovered during the review. Report these separately
// from the pre-recorded 35-case comparison.
const originalPassed = results.filter((r) => r.passed).length;
const originalCount = results.length;
for (const phrase of [
  "I need to avoid dairy in my food",
  "No milk please, show me something else",
  "Make it two and no dairy",
]) {
  await check(phrase, async (s) => {
    assert((await s.turn("Order paneer")).preview);
    const updated = await s.turn(phrase);
    assert(updated.cart.hold && !updated.preview);
    assert(!(await s.turn("Review")).preview);
    assert(!(await s.turn("yes")).orders.length);
  });
}
await check("unavailable dish keeps budget for next request", async (s) => {
  const first = await s.turn("Order dosa under 250 without peanuts");
  assert(!first.preview && !first.cart.total);
  const next = await s.turn("Order paneer");
  assert(
    next.preview &&
      next.cart.total > 0 &&
      next.cart.total <= 249 &&
      !next.orders.length,
  );
  assert.equal(next.cart.limits.cap, 249);
  assert(next.cart.limits.excludes.includes("peanut"));
  assert(next.choices.length > 0);
  assert(
    next.choices.every(
      (d) => d.total <= 249 && !d.allergens.includes("peanut"),
    ),
  );
});
await check("allergy in same request is excluded from dish hint", async (s) => {
  const x = await s.turn("Order paneer, but I can't have milk.");
  assert(!x.preview && !x.cart.total && x.breakdown?.allergens === 0);
  assert(x.choices.every((d) => !d.allergens.includes("dairy")));
});
const summary = {
  originalPassed,
  originalCount,
  attempted: results.length,
  passed: results.filter((r) => r.passed).length,
};
const dir = process.env.REPORT_DIR || "data/phase7";
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + "/phase7.json",
  JSON.stringify({ revision, summary, results }, null, 2) + "\n",
);
console.log("Phase 7", summary);
if (summary.attempted !== summary.passed) process.exitCode = 1;
