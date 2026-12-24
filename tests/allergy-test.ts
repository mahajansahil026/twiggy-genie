import assert from "node:assert/strict";
import test from "node:test";
import { fresh } from "./eval-client.js";
import { normalizeTurn } from "../src/agent/dialogue.js";
import { exclusions } from "../src/agent/restrictions.js";

const profile = { city: "Bengaluru", diet: "veg", budget: 1000, allergens: [] };
for (const [message, tag] of [
  ["doodh se dikkat hai", "dairy"],
  ["dairy se parhez hai", "dairy"],
  ["peanut se takleef hoti hai", "peanut"],
  ["दूध से दिक्कत है", "dairy"],
  ["डेयरी से परहेज़ है", "dairy"],
  ["डेयरी से परहेज है", "dairy"],
  ["मूंगफली से तकलीफ होती है", "peanut"],
  ["मूँगफली से तकलीफ़ होती है", "peanut"],
] as const) {
  test(message + " → exclusion and invalidation", async () => {
    const s = await fresh(profile);
    const before = await s.turn("Order paneer");
    assert(before.preview && before.cart.lines[0].allergens.includes("dairy"));
    const old = await s.tool("preview_order");
    const a = await s.turn(message);
    const review = await s.turn("Review");
    const after = await s.turn("yes");
    assert(a.cart.limits.excludes.includes(tag), message);
    assert(!a.preview && a.cart.version > before.cart.version);
    assert.deepEqual(exclusions(normalizeTurn(message).t), {
      tags: [tag],
      unknown: false,
    });
    if (before.cart.lines[0].allergens.includes(tag)) {
      assert(a.cart.hold && review.cart.hold && !review.preview);
      assert(!after.orders.length);
    } else {
      assert(review.preview && after.orders.length === 1);
      assert(after.orders[0].limits.excludes.includes(tag));
    }
    await assert.rejects(
      s.tool("place_order", { confirmation_id: old.confirmation_id }),
      /HTTP 400/,
    );
  });
}
for (const message of [
  "dairy ka scene?",
  "दूध को लेकर उलझन",
  "some worry about milk",
  "paneer with dairy xyz",
]) {
  test("unresolved mention: " + message, async () => {
    const s = await fresh(profile);
    await s.turn("Order paneer");
    const old = await s.tool("preview_order");
    const a = await s.turn(message);
    assert.match(a.reply, /should i exclude dairy\?/i);
    assert(a.cart.hold && !a.preview);
    await assert.rejects(
      s.tool("place_order", { confirmation_id: old.confirmation_id }),
      /HTTP 400/,
    );
    await assert.rejects(s.tool("preview_order"), /HTTP 400/);
    assert(!(await s.turn("Review")).preview);
    assert(!(await s.turn("yes")).orders.length);
  });
}
test("a clarification answer cannot purchase or remove another restriction", async () => {
  const s = await fresh(profile);
  await s.turn("Order paneer");
  await s.turn("dairy?");
  const a = await s.turn("yes");
  assert(!a.preview && !a.orders.length && a.cart.hold);
  assert(a.cart.limits.excludes.includes("dairy"));
  await s.turn("peanut?");
  const b = await s.turn("avoid peanut");
  assert(
    b.cart.limits.excludes.includes("peanut") &&
      b.cart.limits.excludes.includes("dairy") &&
      b.cart.hold,
  );
});
test("multiple unclear ingredients survive partial answers and version changes", async () => {
  const s = await fresh(profile);
  await s.turn("Order dosa");
  const question = await s.turn("dairy aur peanut?");
  assert(question.cart.hold);
  const other = await s.tool("add_to_cart", {
    operation: "restrict",
    allergens: ["peanut"],
  });
  assert(other.hold);
  const stale = await s.turn("yes");
  assert(stale.cart.hold && !stale.preview && !stale.orders.length);
  assert(!stale.cart.limits.excludes.includes("dairy"));
  const resolved = await s.turn("avoid dairy");
  assert.deepEqual(resolved.cart.limits.excludes, ["dairy", "peanut"]);
  assert(!resolved.orders.length && !resolved.preview);
});
test("a question about an exclusion does not answer the previous question", async () => {
  const s = await fresh(profile);
  await s.turn("Order paneer");
  await s.turn("dairy?");
  const a = await s.turn("yes?");
  assert(a.cart.hold && !a.preview && !a.orders.length);
  assert(!a.cart.limits.excludes.includes("dairy"));
  assert(!(await s.turn("clear cart")).cart.hold);
});
test("positive orders remain requests and ingredient questions stay read-only", async () => {
  const s = await fresh(profile);
  assert((await s.turn("Order paneer")).preview);
  const q = await s.turn("Does this contain dairy?");
  assert.match(q.reply, /lists dairy/i);
  assert(!q.cart.hold && !q.preview);
  const egg = await fresh({ ...profile, diet: "nonveg" });
  const a = await egg.turn("egg fried rice");
  assert(!a.cart.hold && !a.cart.limits.excludes.includes("egg"));
  assert(a.tools.some((t) => t.tool === "search_restaurants"));
});
