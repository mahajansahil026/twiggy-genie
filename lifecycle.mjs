import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const base = process.env.BASE || "http://127.0.0.1:4318";
const http = async (path, data, token) => {
  const r = await fetch(base + "/api/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error(path + " " + r.status);
  return r.json();
};
const make = async () =>
  (
    await http("eval/token", {
      diet: "veg",
      allergens: ["peanut"],
      budget: 800,
      city: "Bengaluru",
    })
  ).token;
const [alice, bob] = await Promise.all([make(), make()]);
const tool = (name, args = {}) => http("tools/" + name, args, alice);
const { code } = await http("invite", {}, alice);
await http("join", { code, dish_id: "D2114" }, bob);
const view = await tool("view_cart");
assert.equal(view.lines[0].id, "D2114");
assert.equal((await http("me", undefined, bob)).cart.lines.length, 0);
const quote = await tool("preview_order");
assert.equal(quote.total, 272);
console.log(
  "Host received guest addition. Guest cart isolated. Quoted INR 272.",
);
const placed = await tool("place_order", {
  confirmation_id: quote.confirmation_id,
});
const stream = await fetch(base + "/api/events", {
  headers: { Authorization: "Bearer " + alice },
  signal: AbortSignal.timeout(105000),
});
assert(stream.ok);
assert.match(stream.headers.get("content-type"), /text\/event-stream/);
const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
let buffer = "";
async function nextData() {
  for (;;) {
    const split = buffer.indexOf("\n\n");
    if (split !== -1) {
      const packet = buffer.slice(0, split);
      buffer = buffer.slice(split + 2);
      if (packet.startsWith(":")) continue;
      assert(packet.startsWith("data: "));
      return JSON.parse(packet.slice(6));
    }
    const { done, value } = await reader.read();
    if (done) return null;
    buffer += value;
  }
}
const observed = new Set();
const start = Date.now();
while (Date.now() - start < 95000) {
  const state = await tool("track_order", { order_id: placed.order_id });
  if (!observed.has(state.status)) {
    observed.add(state.status);
    console.log(state.status, Math.round((Date.now() - start) / 1000) + "s");
  }
  if (state.status === "DELIVERED") break;
  await wait(3900);
}
assert.deepEqual(
  [...observed],
  ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"],
);
for (const status of observed) {
  const event = await nextData();
  assert.equal(event.orders.length, 1);
  assert.equal(event.orders[0].order_id, placed.order_id);
  assert.equal(event.orders[0].status, status);
  assert.equal(event.cart.total, 0);
}
assert.equal((await http("me", undefined, bob)).orders.length, 0);
await Promise.all([alice, bob].map((t) => http("logout", {}, t)));
assert.equal(await nextData(), null, "Expected the stream to end after logout");
console.log(
  "PASS lifecycle, changed-only SSE updates, logout and cross-account separation",
);
