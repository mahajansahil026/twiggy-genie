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
  "6 read-only price checks, refusal and conditional checkout, 3 persistent exclusion cases, browsing control",
);
