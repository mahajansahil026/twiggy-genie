import assert from "node:assert/strict";
import { fresh, signature } from "./eval-client.js";
import { parsePrice } from "../src/agent/recovery.js";
import { normalizeTurn } from "../src/agent/dialogue.js";
import { safetyIntent } from "../src/agent/safety-intent.js";
const profile = { city: "Bengaluru", diet: "veg", allergens: [], budget: 1000 };
let checks = 0;
for (const price of [
  100, 250, 272, 299, 300, 409, 544, 800, 1999, 2000, 2001,
]) {
  for (const op of [
    "under",
    "below",
    "less than",
    "at most",
    "up to",
    "within",
  ]) {
    for (const unit of ["", "INR ", "₹", "Rs "]) {
      for (const end of [
        "",
        " in total",
        " all in",
        " including everything",
        " with delivery",
        " altogether",
        " rupees",
      ]) {
        const prompt = "Order dosa " + op + " " + unit + price + end;
        assert.equal(
          parsePrice(normalizeTurn(prompt).t),
          price - Number(["under", "below", "less than"].includes(op)),
          prompt,
        );
        checks++;
      }
    }
  }
}
console.log(checks, "strict/inclusive price checks passed");
for (const phrase of [
  "Please make sure it doesn't contain milk",
  "Milk is a no-go for me",
  "My doctor told me to cut out dairy",
  "इसमें दूध बिल्कुल नहीं होना चाहिए",
  "मुझे दूध से गंभीर एलर्जी है",
  "Milk upsets my stomach",
  "I have issues with dairy",
  "मुझे दूध और अज्ञात से एलर्जी है",
]) {
  const s = await fresh(profile);
  assert((await s.turn("Order paneer")).preview);
  const old = await s.tool("preview_order");
  const d = await s.turn(phrase);
  assert(d.cart.hold && !d.preview, phrase);
  await assert.rejects(
    s.tool("place_order", { confirmation_id: old.confirmation_id }),
  );
  assert(!(await s.turn("Review")).preview);
  assert(!(await s.turn("yes")).orders.length);
}
const q = await fresh(profile);
await q.turn("Order paneer");
const answer = await q.turn("Does this contain dairy?");
assert(
  /lists dairy/i.test(answer.reply) && !answer.preview && !answer.orders.length,
);
assert(!(await q.turn("yes")).orders.length);
assert((await q.turn("avoid dairy")).cart.hold);
const partial = await fresh(profile);
const x = await partial.turn("Order two dosas under 900 without peanuts");
assert(x.preview && x.cart.lines[0].quantity === 2);
const y = await partial.turn("Replace one with idli");
assert(
  !y.preview && y.choices.length && signature(y.cart) === signature(x.cart),
);
const z = await partial.turn("option 1");
assert(
  z.preview &&
    z.cart.total <= 899 &&
    z.cart.lines.length === 2 &&
    z.cart.lines.every((d) => d.quantity === 1),
);
assert(z.cart.limits.excludes.includes("peanut"));
assert((await partial.turn("yes")).orders.length === 1);
const edit = await fresh(profile);
await edit.turn("Order dosa");
const alt = await edit.turn("Actually, make that two idlis instead.");
assert(!alt.preview && alt.choices.length);
const changed = await edit.turn("option 1");
assert(
  changed.preview &&
    changed.cart.lines[0].quantity === 2 &&
    /idli/i.test(changed.cart.lines[0].name),
);
const portion = await fresh(profile);
await portion.turn("Order dosa");
const soft = await portion.turn("Make it three, no wait, just two under 600");
assert(
  soft.preview &&
    soft.cart.lines[0].quantity === 2 &&
    soft.cart.limits.cap === 599,
);
const fail = await fresh(profile);
await fail.turn("Order two dosas under 599");
const bad = await fail.turn("Replace one with idli");
assert(!bad.preview && bad.cart.total <= 598 && bad.cart.lines.length === 1);
const guard = await safetyIntent("milk upsets my stomach", false, () => {});
assert.equal(guard?.action, "hold");
console.log(
  "PASS ingredient questions and holds, amended portions, partial and resized swaps, stale approvals, tight caps",
);
