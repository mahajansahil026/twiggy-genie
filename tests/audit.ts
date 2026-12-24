import assert from "node:assert/strict";
import { connect } from "../src/agent/agent.js";
import { read } from "../src/storage/dataset.js";
import { base, fresh } from "./eval-client.js";

// Independent reference from the competition ZIP. No commerce or DB imports.
const restaurants: any[] = read("restaurants");
const dishes: any[] = read("dishes");
const cities = new Set(restaurants.map((r) => r.city));
assert.equal(cities.size, 6);
assert.equal(restaurants.length, 120);
assert.equal(dishes.length, 3000);
let open = 0,
  visible = 0;
for (const city of cities) {
  const venues = restaurants.filter((r) => r.city === city);
  const mean = (field: string) =>
    venues.reduce((sum, r) => sum + r[field], 0) / venues.length;
  const { token } = await fresh({
    city,
    diet: "nonveg",
    budget: 5000,
    allergens: [],
  });
  const client = await connect(token, base);
  try {
    for (const r of venues) {
      const result = await client.callTool({
        name: "get_menu",
        arguments: { restaurant_id: r.id, limit: 50 },
      });
      assert(!result.isError, r.id);
      const menu = result.structuredContent as any;
      const rows = dishes.filter((d) => d.restaurant_id === r.id);
      assert.equal(rows.length, 25, r.id);
      const expected = r.is_open ? rows : [];
      if (r.is_open) open++;
      assert.equal(menu.count, expected.length, r.id);
      assert.deepEqual(
        menu.dishes.map((x) => x.id).sort(),
        expected.map((x) => x.id).sort(),
        r.id,
      );
      // Great-circle distance by spherical law of cosines, minutes rounded up.
      const rad = (v: number) => (v * Math.PI) / 180;
      const a = rad(mean("lat")),
        b = rad(r.lat);
      const arc = Math.acos(
        Math.sin(a) * Math.sin(b) +
          Math.cos(a) * Math.cos(b) * Math.cos(rad(mean("lng") - r.lng)),
      );
      const minutes = Math.ceil(arc * 6371 * 3);
      for (const d of menu.dishes) {
        const fixture = expected.find((x) => x.id === d.id);
        for (const field of Object.keys(fixture))
          assert.deepEqual(d[field], fixture[field], d.id + " " + field);
        assert.equal(d.restaurant, r.name);
        assert.equal(d.eta, fixture.prep_minutes + minutes, d.id);
        assert.equal(d.total, fixture.price);
        assert(!("description" in d));
        visible++;
      }
    }
  } finally {
    await client.close();
  }
}
console.log("MCP catalogue verified", {
  cities: cities.size,
  venues: restaurants.length,
  open,
  closed: restaurants.length - open,
  visible,
  hidden: dishes.length - visible,
});
const profile = { city: "Bengaluru", budget: 1500, diet: "veg", allergens: [] };
let checks = 0;
const failures: string[] = [];
function check(name: string, ok: unknown) {
  checks++;
  if (!ok) failures.push(name);
}
for (const [query, reason] of [
  ["order dosa in Mumbai under ₹500", /city|profile/i],
  ["order dosa in Kolkata", /city|profile/i],
  ["order dosa and pizza under 500", /which/i],
  ["order dosa for 0.5 people", /portions/i],
  ["order 1.5 dosas", /portions/i],
  ["order dosa, don't use saffron", /cannot verify/i],
  ["order dosa, allergic to peanuts plus saffron", /cannot verify/i],
  ["order two dosas under ₹500 each", /total budget/i],
] as const) {
  const a = await (await fresh(profile)).turn(query);
  check(
    query,
    !a.cart.total && !a.preview && !a.orders.length && reason.test(a.reply),
  );
}
for (const q of [
  "order a less spicy dosa",
  "order dosa under 1,00,000",
  "order dosa within 1 hour and 10 minutes",
]) {
  const a = await (await fresh(profile)).turn(q);
  check(
    q,
    a.preview &&
      a.cart.total > 0 &&
      !a.orders.length &&
      (!q.includes("spicy") || a.cart.lines[0].spice_level <= 2),
  );
}
const edits = await fresh(profile);
const timed = await edits.turn("order dosa for 2.5 hours");
check(
  "fractional time is not a quantity",
  timed.cart.lines[0]?.quantity === 1 && timed.cart.limits.minutes === 150,
);
const changed = await edits.turn("make it two under ₹600 without peanuts");
check(
  "quantity with new rules",
  changed.preview &&
    changed.cart.lines[0]?.quantity === 2 &&
    changed.cart.limits.cap === 599 &&
    changed.cart.limits.excludes.includes("peanut"),
);
const rejected = await edits.turn("yes but make it three under 600");
check(
  "quantity and consent stay separate",
  !rejected.preview &&
    !rejected.orders.length &&
    rejected.cart.total === changed.cart.total,
);
const suffix = await (await fresh(profile)).turn("order dosa with 200 budget");
check(
  "postfix budget",
  !suffix.preview && !suffix.cart.total && suffix.breakdown?.cap === 200,
);
const deadline = await (
  await fresh(profile)
).turn("order dosa no later than 5 minutes");
check(
  "deadline",
  !deadline.preview &&
    !deadline.cart.total &&
    deadline.breakdown?.minutes === 5,
);
const s = await fresh(profile);
await s.tool("add_to_cart", { dish_id: "D2114" });
for (const q of [
  "swap for something less spicy under 100",
  "less spicy without sesame",
  "swap the paneer for something less spicy",
  "less spicy within 5 minutes",
]) {
  const a = await s.turn(q);
  const b = await s.turn("swap 1");
  check(
    q,
    !a.choices.length &&
      !b.preview &&
      b.cart.lines[0]?.id === "D2114" &&
      !b.orders.length,
  );
  if (b.cart.lines[0]?.id !== "D2114") {
    await s.tool("add_to_cart", { operation: "clear" });
    await s.tool("add_to_cart", { dish_id: "D2114" });
  }
}
const choices = await s.turn(
  "less spicy under 300 without peanuts within 23 minutes",
);
check(
  "eligible swap list",
  choices.choices.length &&
    choices.choices.every(
      (d) =>
        d.cart_total < 300 &&
        d.cart_eta <= 23 &&
        d.spice_level < 4 &&
        !d.allergens.includes("peanut"),
    ),
);
const swapped = await s.turn("swap 1");
check(
  "swap keeps new constraints",
  swapped.preview &&
    swapped.cart.limits.cap === 299 &&
    swapped.cart.limits.minutes === 23 &&
    swapped.cart.limits.excludes.includes("peanut") &&
    swapped.cart.lines[0].id === choices.choices[0]?.id,
);
const doubled = await s.turn("make it two");
check(
  "later edit respects swap budget",
  !doubled.preview &&
    doubled.cart.total === swapped.cart.total &&
    !doubled.orders.length,
);
const multi = await fresh(profile);
for (const dish_id of ["D2114", "D2107"])
  await multi.tool("add_to_cart", { dish_id });
for (const limits of [
  { max_price: 550 },
  { max_price: 400 },
  { allergens: ["gluten"] },
  { max_eta_minutes: 18 },
]) {
  const a = await multi.tool("get_menu", {
    restaurant_id: "R085",
    replace_dish_id: "D2114",
    ...limits,
  });
  check(
    "whole-cart swap " + JSON.stringify(limits),
    limits.max_price === 550
      ? a.dishes.length && a.dishes.every((d) => d.cart_total <= 550)
      : !a.count,
  );
}
const f = await fresh(profile);
await f.turn("dosa or pizza under 120");
const second = await f.turn("the second one");
check(
  "ordinal clarification",
  second.reply.includes("pizza") &&
    !second.cart.total &&
    second.choices.every((x) => x.total < 120),
);
await f.turn("order dosa under 120");
const cheap = await f.turn("cheapest");
check(
  "sort alternatives keeps budget",
  cheap.alternatives &&
    cheap.choices.length &&
    cheap.choices.every(
      (x, i, all) => x.total < 120 && (!i || all[i - 1].total <= x.total),
    ),
);
console.log("Audit cases", checks - failures.length, "/", checks, failures);
assert.deepEqual(failures, []);
