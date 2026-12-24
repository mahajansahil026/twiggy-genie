import assert from "node:assert/strict";
import { fresh, signature, revision } from "./eval-client.js";
const profile = { city: "Bengaluru", diet: "veg", budget: 1000, allergens: [] };
const user = await fresh(profile);
const initial = await user.turn("Order dosa");
assert(initial.preview && initial.cart.total === 272);
for (const [message, pattern] of [
  ["Is that under 250?", /No\. .*₹23 over the ₹249/],
  ["Is my bill within ₹272?", /Yes\. .*exactly at the ₹272/],
  [
    "Could you check whether this is less than 273?",
    /Yes\. .*exactly at the ₹272/,
  ],
  [
    "Is that under 250 rupees, including delivery?",
    /No\. .*₹23 over the ₹249.*delivery/i,
  ],
  [
    "Would the total be within ₹272 with all fees?",
    /Yes\. .*exactly at the ₹272/,
  ],
  ["How much more would a second dosa cost?", /₹544.*₹272 more/],
  ["How much would a second masala dosa cost?", /₹544.*₹272 more/],
  ["How much more would a second pizza cost?", /Which cart item/],
  ["Can I afford it?", /Yes\. .*₹272.*₹1000/],
  ["How much for two of the same?", /₹544/],
  ["What if I get two more of the same?", /₹816/],
] as const) {
  const a = await user.turn(message);
  assert.match(a.reply, pattern);
  assert.deepEqual(
    a.tools.map((t) => t.tool),
    ["view_cart"],
  );
  assert(!a.preview && !a.orders.length && !a.cart.hold);
  assert.equal(signature(a.cart), signature(initial.cart));
  assert.equal(a.cart.version, initial.cart.version);
  assert.equal(a.cart.limits.cap, 1000);
}
assert.equal((await user.turn("yes")).orders.length, 0);
const old = await user.tool("preview_order");
const stop = await user.turn("Please don't place it yet");
assert.match(stop.reply, /stopped/);
await assert.rejects(
  user.tool("place_order", { confirmation_id: old.confirmation_id }),
  /HTTP 400/,
);
assert((await user.turn("Review")).preview);
const tightened = await user.turn("Yes, but only if it is under 250");
assert(tightened.cart.hold && tightened.cart.limits.cap === 249);
assert(
  !(await user.turn("review")).preview &&
    !(await user.turn("yes")).orders.length,
);
for (const limit of [
  "250 is my hard stop",
  "₹250 is our absolute hard limit",
  "My hard stop is 250",
  "Yes, but 250 is my hard stop",
]) {
  const u = await fresh(profile);
  const x = await u.turn("Order dosa");
  const before = await u.tool("preview_order");
  const a = await u.turn(limit);
  assert.equal(a.cart.limits.cap, 250, limit);
  assert(a.cart.hold && a.cart.version > x.cart.version && !a.preview);
  await assert.rejects(
    u.tool("place_order", { confirmation_id: before.confirmation_id }),
    /HTTP 400/,
  );
  assert(
    !(await u.turn("Review")).preview && !(await u.turn("yes")).orders.length,
  );
}
const edits = await fresh(profile);
await edits.turn("Order dosa");
const two = await edits.turn("Make it two");
assert.equal(two.cart.total, 544);
const unclear = await edits.turn("How much more would a second dosa cost?");
assert.match(unclear.reply, /already|how many/i);
assert.equal(unclear.cart.version, two.cart.version);
const tentative = await edits.turn("Just kidding, go back to one?");
assert(!tentative.preview && !tentative.orders.length);
assert.equal(tentative.cart.total, 544);
const previous = await edits.tool("preview_order");
const one = await edits.turn("Just kidding, go back to one");
assert(
  one.preview && one.cart.version > two.cart.version && !one.orders.length,
);
assert.equal(one.cart.total, 272);
assert.equal(one.cart.lines[0].quantity, 1);
await assert.rejects(
  edits.tool("place_order", { confirmation_id: previous.confirmation_id }),
  /HTTP 400/,
);
const boundary = await edits.turn("272 is my hard stop");
assert.equal(boundary.cart.limits.cap, 272);
assert(!boundary.cart.hold && !boundary.orders.length);
const tooMany = await edits.turn("Go back to two");
assert.equal(tooMany.cart.total, 272);
assert(!tooMany.orders.length);
for (const warning of [
  "Please, I need dairy-free food",
  "Actually, we require dairy free meals",
  "I forgot to mention I need food without milk",
]) {
  const u = await fresh(profile);
  const x = await u.turn("Order paneer");
  assert(x.preview && x.cart.lines[0].allergens.includes("dairy"));
  const before = await u.tool("preview_order");
  const a = await u.turn(warning);
  assert(a.cart.hold && !a.preview, warning);
  assert(!a.orders.length && a.cart.version > x.cart.version);
  await assert.rejects(
    u.tool("place_order", { confirmation_id: before.confirmation_id }),
    /HTTP 400/,
  );
  assert(
    !(await u.turn("Review")).preview && !(await u.turn("yes")).orders.length,
  );
}
const other = await fresh(profile);
const start = await other.turn("Order paneer");
const browse = await other.turn("Show dairy-free options");
assert(
  !browse.cart.hold &&
    start.cart.version === browse.cart.version &&
    !browse.preview,
);
assert.equal(signature(start.cart), signature(browse.cart));
console.log(
  "PASS",
  revision || "local",
  "11 read-only price checks, budget boundaries, portion correction, refusal and conditional checkout, 3 persistent exclusion cases, browsing control",
);
