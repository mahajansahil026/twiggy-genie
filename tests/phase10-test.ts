import assert from "node:assert/strict";
import { fresh, base, signature } from "./eval-client.js";
import { quotePlan, quote } from "../src/agent/simulation.js";
import { parsePrice } from "../src/agent/recovery.js";
const profile = { city: "Bengaluru", diet: "veg", budget: 1000, allergens: [] };
const s = await fresh(profile);
const x = await s.turn("Order dosa");
assert(x.preview && x.cart.total === 272);
for (const [q, total] of [
  ["Could you tell me how much two would cost?", 544],
  ["Can we get three and still stay under 700?", 816],
  ["What if I remove one?", 0],
] as const) {
  const a = await s.turn(q);
  assert(
    a.reply.includes("₹" + total) &&
      !a.preview &&
      signature(a.cart) === signature(x.cart) &&
      a.cart.version === x.cart.version,
  );
  assert.deepEqual(
    a.tools.map((e) => e.tool),
    ["view_cart"],
  );
  if (total === 816)
    assert(a.reply.includes("₹544") && a.reply.includes("₹117"));
}
assert.equal((await s.turn("yes")).orders.length, 0);
const three = await s.turn("Add two more, so three in total");
assert(three.preview && three.cart.total === 816);
const two = await s.turn("Actually, make that three. Wait, just two.");
assert(two.preview && two.cart.total === 544);
const conflict = await s.turn("Add one more so four total");
assert(
  !conflict.preview &&
    conflict.cart.total === 544 &&
    conflict.reply.includes("?"),
);
const old = await s.tool("preview_order");
const hold = await s.turn("I can only spend 250 rupees");
assert(hold.cart.hold && hold.cart.limits.cap === 250);
assert(
  !(await s.turn("Review")).preview && !(await s.turn("yes")).orders.length,
);
await assert.rejects(
  s.tool("place_order", { confirmation_id: old.confirmation_id }),
  /HTTP 400/,
);
const dairy = await fresh(profile);
await dairy.turn("Order paneer");
const blocked = await dairy.turn("I need dairy free food");
assert(blocked.cart.hold && !blocked.preview);
assert(
  !(await dairy.turn("Review")).preview &&
    !(await dairy.turn("yes")).orders.length,
);
const u = await fresh(profile);
await u.turn("Order dosa");
assert((await u.turn("I can only spend a little")).cart.hold);
assert(!(await u.turn("review")).preview);
for (const [q, cap] of [
  ["Mere paas sirf 250 rupaye hain", 250],
  ["Keep a hundred aside from my 500 budget", 400],
  ["I have 450 but save 100 for later", 350],
  ["I can only spend 340 rupees under 310", 309],
] as const)
  assert.equal(parsePrice(q.toLowerCase()), cap);
const pair = {
  ...x.cart,
  lines: [
    ...x.cart.lines,
    { id: "D0000", price: 110, eta: 21, name: "Idli", quantity: 1 },
  ],
  total: 382,
};
const check = (q: string) => quote(pair, quotePlan(q)!, () => {});
assert.match(check("how much for two"), /which cart item/i);
assert.match(check("how much for two of the first one"), /₹654/);
assert.match(
  check("how much more would a second idli cost"),
  /₹492.*₹110 more/,
);
assert.match(
  check("how much more would a second one cost"),
  /which cart item/i,
);
const a = await fresh(profile),
  b = await fresh(profile);
const rate = async (vote: string, id?: string) =>
  fetch(base + "/api/taste", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + a.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ vote, id }),
  });
const list = async () =>
  (await a.tool("search_restaurants", { personalized: true })).dishes;
const chosen = (await list())[2];
assert((await rate("like", chosen.id)).ok);
const top = (await list())[0];
assert.equal(top.name.split(" (")[0], chosen.name.split(" (")[0]);
assert.match(top.reason, /favourite/);
assert.equal((await b.me()).ratings.length, 0);
assert((await rate("less", chosen.id)).ok);
assert.notEqual(
  (await list())[0].name.split(" (")[0],
  chosen.name.split(" (")[0],
);
assert.equal((await a.me()).ratings.length, 1);
assert.equal((await rate("like", "D9999")).status, 400);
assert((await rate("reset")).ok);
const cleared = await a.me();
assert(!cleared.ratings.length && cleared.tasteSince > 0);
console.log(
  "PASS quotes, corrections, bounds, stale approvals, isolated preference ranking and reset",
);
