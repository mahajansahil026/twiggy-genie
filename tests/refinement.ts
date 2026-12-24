import assert from "node:assert/strict";
import { auditBasket, base, fresh, signature } from "./eval-client.js";
import { parsePrice, parseMinutes, parsePeople } from "../src/agent/recovery.js";

assert.equal(parsePrice("delivery under 30 minutes"), undefined);
assert.equal(parsePrice("orders 3 plates within 45 min"), undefined);
assert.equal(parsePrice("below ₹2,000, budget 450, under 300"), 299);
assert.equal(parsePrice("₹500 se kam"), 499);
assert.equal(parseMinutes("in 40 minutes, ideally under 30 mins"), 29);
assert.equal(parsePeople("order 10 paneer biryanis for the office"), 10);
assert.equal(parsePeople("do you have pizza"), undefined);
assert.equal(parsePeople("do dosas"), 2);

const profile = { diet: "veg", allergens: [], city: "Bengaluru", budget: 1000 };
const s = await fresh(profile);
const turn = async (text: string) => {
  const x = await s.turn(text);
  assert.equal(x.orders.length, 0, "Unexpected order for " + text);
  assert.deepEqual(auditBasket(x.cart, profile, profile.budget), []);
  return x;
};
const pair = await turn("order two dosas under ₹800");
assert(pair.preview && pair.cart.total < 800);
assert.equal(pair.cart.lines[0].quantity, 2);
assert.match(pair.cart.lines[0].name, /dosa/i);
const id = pair.cart.lines[0].id;
const one = await turn("quantity " + id + " 1");
assert.equal(one.cart.total * 2, pair.cart.total);
const removed = await turn("quantity " + id + " 0");
assert.equal(removed.cart.lines.length, 0);
assert(!removed.preview);
assert.match((await turn("yes")).reply, /review/i);
const capped = await turn("order paneer under ₹650 and below ₹200");
assert(capped.cart.total > 0 && capped.cart.total < 200);
assert(capped.choices.every((d: any) => d.total < 200));
await turn("clear cart");
for (const request of [
  "order dosa, avoid sesame",
  "order vegan pizza",
  "order dosa without peanuts or mustard",
]) {
  const x = await turn(request);
  assert(!x.preview && !x.cart.total && !x.choices.length);
  assert.match(x.reply, /cannot verify|no verified/i);
}
console.log(
  "PASS quantities, final removal, retired approval, strictest limit and unverified restrictions",
);

const ask = await turn("order dosa or pizza under ₹500, no peanuts");
assert(!ask.cart.total && !ask.preview && !ask.choices.length);
assert.equal(ask.reply.split("?").length, 2);
assert.match(ask.reply, /dosa or pizza/i);
const list = await turn("dosa");
assert(list.choices.length > 0 && !list.cart.total);
assert(
  list.choices.every(
    (d: any) =>
      /dosa/i.test(d.name) && d.total < 500 && !d.allergens.includes("peanut"),
  ),
);
const selected = await turn("option 1");
assert(selected.preview && selected.cart.lines[0].id === list.choices[0].id);
await turn("clear cart");
await turn("find dosa under ₹700 without peanuts");
const again = await turn("make it two");
assert(again.choices.length > 0 && !again.cart.total);
assert(
  again.choices.every(
    (d: any) =>
      d.quantity === 2 &&
      d.total === d.price * 2 &&
      d.total < 700 &&
      !d.allergens.includes("peanut"),
  ),
);
const staged = await turn("option 1");
assert(staged.preview && staged.cart.lines[0].quantity === 2);
assert.deepEqual(auditBasket(staged.cart, profile, 699, "peanut"), []);
const denied = await turn("yes but make it 100");
assert(!denied.preview && signature(denied.cart) === signature(staged.cart));
assert.match((await turn("yes")).reply, /review/i);
await turn("review");
await s.tool("add_to_cart", { operation: "clear" });
assert(!(await turn("yes")).cart.total);
console.log(
  "PASS clarification, follow-up constraints, changed cart and stale approval",
);

const post = (message: string) =>
  fetch(base + "/api/chat", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + s.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
    signal: AbortSignal.timeout(30000),
  });
// Dispatch both searches together. Waiting a network round trip for headers
// could let the first request finish before a second reaches the server.
const responses = await Promise.all([
  post("find spicy dosa under ₹600"),
  post("find spicy dosa under ₹600"),
]);
const [first, overlapping] = responses.sort((a, b) => a.status - b.status);
assert(first.ok);
assert.equal(overlapping.status, 409);
assert.match(await overlapping.text(), /still being processed/);
const events = (await first.text())
  .trim()
  .split("\n")
  .map((x) => JSON.parse(x));
assert.equal(events.at(-1).done, true);
assert(!(await turn("yes")).cart.total);
console.log("PASS overlapping turns rejected and chat stream completed");
