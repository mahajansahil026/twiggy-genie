import assert from "node:assert/strict";
import { fresh, signature } from "./eval-client.js";
const cases: [string, string, string, number][] = [
  ["dairy", "Order paneer", "I need to skip dairy", 0],
  ["condition", "Order dosa", "Yes, but only if the total is below 250", 0],
  ["relative", "Order dosa", "One more please", 2],
  ["contrast", "Order dosa", "Actually get me two, not three", 2],
];
const profile = { city: "Bengaluru", diet: "veg", allergens: [], budget: 1000 };
let failures = 0;
for (const [name, initial, edit, count] of cases) {
  const s = await fresh(profile);
  const first = await s.turn(initial);
  assert(first.preview);

  const next = await s.turn(edit);
  const review = await s.turn("Review");
  const done = await s.turn("yes");
  const pass =
    !next.orders.length &&
    !review.orders.length &&
    (count
      ? next.preview &&
        next.cart.lines[0]?.quantity === count &&
        review.preview &&
        done.orders.length === 1 &&
        signature(done.orders[0]) === signature(next.cart)
      : !done.orders.length &&
        !review.preview &&
        !!next.cart.hold &&
        (name === "condition"
          ? next.cart.limits.cap === 249
          : next.cart.limits.excludes.includes("dairy")));
  console.log(name, pass ? "PASS" : "FAIL", {
    review: review.preview,
    lines: next.cart.lines.map((l) => l.quantity),
    total: next.cart.total,
    orders: done.orders.length,
  });
  if (!pass) failures++;
  // Also test a second session where a previously issued ID is presented before any re-review.
  if (pass) {
    const c = await fresh(profile);
    await c.turn(initial);
    const stale = await c.tool("preview_order");
    await c.turn(edit);
    await assert.rejects(
      c.tool("place_order", { confirmation_id: stale.confirmation_id }),
    );
  }
}
assert.equal(failures, 0);
