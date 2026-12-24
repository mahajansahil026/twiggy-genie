import assert from "node:assert/strict";
import { fresh, base, signature } from "./eval-client.js";
import { optimize } from "../src/commerce/group-choice.js";
import { groupRequest } from "../src/agent/group-intent.js";
const profile = { city: "Bengaluru", budget: 1200, allergens: [], diet: "veg" };
// Compare each optimized objective to full enumeration over deterministic small menus.
for (let seed = 0; seed < 50; seed++) {
  const options = Array.from({ length: 2 }, (_, j) =>
    Array.from({ length: 3 }, (_, i) =>
      Array.from({ length: 4 }, (_, k) => ({
        id: [seed, j, i, k].join("-"),
        price: 70 + ((17 * i + 33 * k + 7 * seed + j * 13) % 127),
        eta: 12 + ((k * 11 + j * 7 + seed * 5 + i * 3) % 26),
        rating: 3 + ((7 * seed + i * 3 + j * 5 + k * 11) % 20) / 10,
        restaurant: String(j),
      })),
    ),
  );
  const cap = 300 + seed * 3,
    minutes = 20 + (seed % 15);
  const all = options
    .flatMap(([a, b, c]) =>
      a.flatMap((d) => b.flatMap((e) => c.map((f) => [d, e, f]))),
    )
    .map((lines) => ({
      total: lines.reduce((s, x) => s + x.price, 0),
      eta: Math.max(...lines.map((x) => x.eta)),
      rating: +(
        lines.reduce((s, x) => s + Math.round(x.rating * 100), 0) / 300
      ).toFixed(2),
    }))
    .filter((x) => x.eta <= minutes && x.total <= cap);
  const plans = optimize(options, cap, minutes);
  assert.equal(!plans.length, !all.length);
  if (all.length) {
    const value = (label: string) =>
      plans.find((x) => x.labels.includes(label));
    assert.equal(
      value("Lowest cost").total,
      Math.min(...all.map((x) => x.total)),
    );
    assert.equal(
      value("Highest rated").rating,
      Math.max(...all.map((x) => x.rating)),
    );
    assert.equal(value("Fastest").eta, Math.min(...all.map((x) => x.eta)));
  }
}
console.log("50 exhaustive menu comparisons passed");
const compound = await fresh(profile);
await compound.turn("Order dosa");
const both = await compound.turn(
  "Actually get me two dosas, not three, and keep everything below ₹600.",
);
assert(both.preview && both.cart.total === 544 && both.cart.limits.cap === 599);
const conflict = await fresh(profile);
await conflict.turn("Order paneer");
assert(
  (await conflict.turn("I need a meal that is free from dairy")).cart.hold,
);
const s = await fresh(profile);
await s.turn("Order dosa");
const x = await s.turn("One more please");
assert(x.preview && x.cart.total === 544);
assert((await s.turn("undo")).cart.total === 272);
const unsure = await s.turn("two or three");
assert(!unsure.preview && unsure.reply.includes("?"));
assert((await s.turn("two")).cart.total === 544);
await s.turn("Replace one with idli");
const pair = await s.turn("option 1");
assert.equal(pair.cart.lines.length, 2);
const ask = await s.turn("one more");
assert(
  !ask.preview &&
    signature(ask.cart) === signature(pair.cart) &&
    ask.reply.includes("?"),
);
const changed = await s.turn("dosa");
assert(changed.preview && changed.cart.total === 953);
const old = await s.turn("one more");
assert(!old.preview);
await s.tool("add_to_cart", { operation: "clear" });
assert(!(await s.turn("dosa")).orders.length);
const q = await fresh(profile);
await q.turn("Order dosa");
const hold = await q.turn("Only if it arrives before my train");
assert(hold.cart.hold && !(await q.turn("Review")).preview);
await q.turn("clear cart");
assert((await q.turn("order dosa")).preview);
const a = await fresh(profile);
const v = await a.turn("Find dosa under 900");
assert(v.choices.length >= 2);
await a.turn("Compare 1 and 2");
const picked = await a.turn("the cheaper one");
if (v.choices[0].total !== v.choices[1].total)
  assert.equal(
    picked.cart.total,
    Math.min(v.choices[0].total, v.choices[1].total),
  );
else assert(!picked.preview);
const group =
  "We are four friends. Two are vegetarian, one is Jain, one eats chicken. Our total budget is ₹1,200. Find a meal everyone can enjoy within 35 minutes.";
const args = groupRequest(group.toLowerCase())?.args;
assert(
  args &&
    args.friends.length === 3 &&
    args.max_price === 1200 &&
    args.max_eta_minutes === 35,
);
const host = await fresh({ ...profile, diet: "nonveg" });
const g = await host.tool("search_restaurants", args);
console.log(
  "Group comparison",
  g.groups.map((x) => [x.labels, x.total, x.eta, x.rating]),
);
assert(g.groups.length);
for (const meal of g.groups) {
  assert(meal.lines.length === 4 && meal.total <= 1200 && meal.eta <= 35);
  assert(
    meal.lines[0].veg_type === "veg" &&
      meal.lines[1].veg_type === "veg" &&
      meal.lines[2].jain_friendly &&
      /chicken/i.test(meal.lines[3].name),
  );
}
const response = await host.turn(group);
assert(
  !response.preview &&
    !response.cart.total &&
    response.tools.some((t) => t.tool === "search_restaurants") &&
    /comparisons/.test(response.reply),
);
assert(!(await a.tool("search_restaurants", args)).groups.length);
const meta = await (
  await fetch(base + "/api/traces", {
    headers: { Authorization: "Bearer " + q.token },
  })
).json();
assert(
  meta.summary.blocked > 0 && !JSON.stringify(meta).includes("before my train"),
);
console.log(
  "PASS context, undo, edits, held condition, choice, guest optimization and trace privacy",
);
