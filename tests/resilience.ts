import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { resolve } from "../src/agent/understanding.js";
import { traceTurn, readTraces, clearTraces } from "../src/traces.js";
const rows = [
  { name: "a", score: 0.56 },
  { name: "b", score: 0.54 },
  { name: "c", score: 0.2 },
];
assert.deepEqual(resolve(rows, "invented").choices, ["a", "b"]);
assert.deepEqual(resolve(rows, "a").choices, ["a", "b"]);
assert.deepEqual(
  resolve([{ name: "a", score: 0.59 }, ...rows.slice(1)], "a").choices,
  ["a"],
);
assert.deepEqual(
  resolve(
    rows.map((x) => ({ ...x, score: x.score / 2 })),
    "a",
  ).choices,
  [],
);
assert.deepEqual(
  resolve([{ name: "a", score: 0.8 }, ...rows.slice(1)], "b").choices,
  ["a"],
);
for (let i = 0; i < 40; i++) traceTurn("temporary").finish("ok");
assert.equal(readTraces("temporary").rows.length, 25);
clearTraces("temporary");
assert.equal(readTraces("temporary").rows.length, 0);
// This test owns the process, isolated in-memory database and loopback server.
Object.assign(process.env, {
  NODE_ENV: "test",
  TEST_DB: "1",
  PORT: "4388",
  HOST: "127.0.0.1",
  BASE: "http://127.0.0.1:4388",
  SIMULATE_MODEL_FAILURE: "both",
});
delete process.env.DATABASE_URL;
delete process.env.OPENAI_API_KEY;
try {
  await import("../src/server.js");
  const { fresh, base, auditBasket, signature } =
    await import("./eval-client.js");
  const p = {
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    budget: 600,
  };
  const s = await fresh(p),
    other = await fresh(p);
  const get = (token: string, method = "GET") =>
    fetch(base + "/api/traces", {
      method,
      headers: { Authorization: "Bearer " + token },
    });
  assert.equal((await get("invalid")).status, 401);
  const search = "Find dosa without peanuts";
  const x = await s.turn(search);
  assert(
    x.choices.length &&
      x.choices.every(
        (c) =>
          c.price <= p.budget &&
          c.veg_type === "veg" &&
          !c.allergens.includes("peanut"),
      ),
  );
  for (const name of ["FLAN-T5", "MiniLM ranking"])
    assert(x.inference.some((i) => i.inference === name && !i.ok));
  assert(!x.preview && !x.orders.length && !x.cart.total);
  const review = await s.turn("option 1");
  assert(review.preview && !review.orders.length);
  assert.deepEqual(auditBasket(review.cart, p, p.budget), []);
  const yes = await s.turn("yes");
  assert.equal(yes.orders.length, 1);
  assert.equal(signature(review.cart), signature(yes.orders[0]));
  const bad = await s.turn("order dosa, allergic to peanuts and saffron");
  assert(!bad.preview && !bad.cart.total && bad.orders.length === 1);
  const log = await (await get(s.token)).json();
  assert.equal(log.summary.requests, 4);
  assert(log.summary.fallback > 0 && log.summary.tools > 0);
  const raw = JSON.stringify(log);
  assert(
    !/dosa|peanut|saffron|confirmation_id|Bengaluru|token/i.test(raw) &&
      !raw.includes(s.token) &&
      !raw.includes(yes.orders[0].order_id),
  );
  assert.equal((await (await get(other.token)).json()).rows.length, 0);
  assert((await get(s.token, "DELETE")).ok);
  assert.equal((await (await get(s.token)).json()).rows.length, 0);
  console.log(
    "PASS refusal, model fallback, confirmed order, private diagnostics and retention",
  );
  await wait(5200);
  process.env.SIMULATE_MODEL_FAILURE = "generator";
  const partial = await other.turn(search);
  assert(partial.inference.some((i) => i.inference === "FLAN-T5" && !i.ok));
  assert(
    partial.inference.some((i) => i.inference === "MiniLM ranking" && i.ok),
  );
  delete process.env.SIMULATE_MODEL_FAILURE;
  const recovered = await other.turn(search);
  assert(
    recovered.inference.length >= 2 && recovered.inference.every((i) => i.ok),
  );
  assert.equal(recovered.cart.total, 0);
  console.log("PASS encoder recovery, decoder outage, full inference restored");
  for (const message of [
    "veg lunch bina milk",
    "Kuch veg dairy free",
    "Find veg under 300, no dairy",
    "Dessert 150 se kam",
    "Find a dessert for 150 rupees",
    "Kuch veg tree nuts nahi",
  ]) {
    const user = await fresh(p);
    const x = await user.turn(message);
    assert(x.choices.length && !x.preview && !x.orders.length && !x.cart.total);
    const dessert = /dessert/i.test(message);
    const forbidden = message.includes("tree nuts") ? "tree_nut" : "dairy";
    assert(
      x.choices.every((d) =>
        dessert
          ? d.cuisine === "Desserts" &&
            d.price <= (message.includes("se kam") ? 149 : 150)
          : !d.allergens.includes(forbidden),
      ),
    );
    assert(!x.inference.some((e) => e.inference === "MiniLM dish"));
  }
  console.log("PASS prices and exclusions stay out of dish suggestions");
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
