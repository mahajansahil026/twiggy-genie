process.env.TEST_DB = "1";
delete process.env.DATABASE_URL;
const { reserveInference, sql, initial, order, items, secret } =
  await import("../src/storage/db.js");
const { run, eligible } = await import("../src/commerce/commerce.js");
import assert from "node:assert/strict";
process.env.OPENAI_DAILY_LIMIT = "2";
assert.equal(
  (
    await Promise.all(Array.from({ length: 6 }, () => reserveInference()))
  ).filter(Boolean).length,
  2,
);
console.log("PASS: concurrent inference quota");
const uid = secret();
const p = { city: "Bengaluru", diet: "veg", allergens: [], budget: 500 };
await sql("insert into accounts(id,state) values($1,$2::text::jsonb)", [
  uid,
  JSON.stringify(initial(p)),
]);
await run(uid, "add_to_cart", { dish_id: "D2114" });
const quote = await run(uid, "preview_order", {});
await sql(
  "update accounts set state=jsonb_set(state,'{preview,expires_at}','0') where id=$1",
  [uid],
);
await assert.rejects(
  run(uid, "place_order", { confirmation_id: quote.confirmation_id }),
  /EXPIRED_PREVIEW/,
);
const fresh = await run(uid, "preview_order", {});
items.R085.is_open = false;
await assert.rejects(
  run(uid, "place_order", { confirmation_id: fresh.confirmation_id }),
  /RESTAURANT_CLOSED/,
);
items.R085.is_open = true;
const result = await run(uid, "place_order", {
  confirmation_id: fresh.confirmation_id,
});
for (const [i, status] of [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
].entries()) {
  assert.equal(
    order({ placed: Date.now() - 15000 * i, id: result.order_id }).status,
    status,
  );
}
const historySearch = () => run(uid, "search_restaurants", { usual: true });
assert.equal((await historySearch()).count, 0);
await sql("update purchases set placed=$1 where id=$2", [
  Date.now() - 75000,
  result.order_id,
]);
assert.equal((await historySearch()).dishes[0].id, "D2114");
items.R085.is_open = false;
assert.equal((await historySearch()).count, 0);
items.R085.is_open = true;
await sql("update purchases set cancelled=true where id=$1", [result.order_id]);
assert.equal((await historySearch()).count, 0);
console.log("PASS history excludes active, closed and cancelled selections");
const dish = items.D2114;
assert.equal(
  eligible({ ...dish, jain_friendly: false }, { ...p, diet: "jain" }),
  "DIET_CONFLICT",
);
assert.equal(
  eligible(
    { ...dish, veg_type: "egg" },
    { ...p, diet: "eggetarian", allergens: ["egg"] },
  ),
  "ALLERGEN_CONFLICT",
);
console.log(
  "PASS: expired quote, restaurant closure, simulator transitions, Jain and egg restrictions",
);
// Compare the bounded planner with a tiny exhaustive reference fixture.
const { planMeals } = await import("../src/commerce/meals.js");
const menu = [
  ["A", "Dosa", "South Indian", 100, 20, 4],
  ["B", "Khichdi", "Healthy", 125, 10, 5],
  ["C", "Custard", "Desserts", 50, 24, 3],
  ["D", "Rasmalai", "Desserts", 75, 15, 4],
].map(([id, name, cuisine, price, eta, rating]) => ({
  id: String(id),
  name: String(name),
  cuisine: String(cuisine),
  restaurant_id: String(id),
  restaurant: String(id),
  price: Number(price),
  eta: Number(eta),
  rating: Number(rating),
}));
for (const cap of [299, 300, 350, 400])
  for (const minutes of [9, 15, 20, 24]) {
    const expected = menu
      .slice(0, 2)
      .flatMap((x) =>
        menu.slice(2).map((y) => ({
          total: 2 * (x.price + y.price),
          eta: Math.max(x.eta, y.eta),
          rating: (x.rating + y.rating) / 2,
        })),
      )
      .filter((o) => o.total <= cap && o.eta <= minutes);
    const actual = planMeals(menu, {
      meal: "main_dessert",
      max_price: cap,
      max_eta_minutes: minutes,
      quantity: 2,
    });
    assert.equal(actual.count, expected.length);
    assert(actual.meals.length <= 3);
    if (expected.length) {
      const by = (label: string) =>
        actual.meals.find((m) => m.labels.includes(label))!;
      assert.equal(
        by("Lowest price").total,
        Math.min(...expected.map((x) => x.total)),
      );
      assert.equal(by("Fastest").eta, Math.min(...expected.map((x) => x.eta)));
      assert.equal(
        by("Top rated").rating,
        Math.max(...expected.map((x) => x.rating)),
      );
    }
  }
const account = async (budget: number) => {
  const id = secret();
  await sql("insert into accounts(id,state) values($1,$2::text::jsonb)", [
    id,
    JSON.stringify(initial({ ...p, budget })),
  ]);
  return id;
};
const id = await account(500);
const quoteMeal = await run(id, "search_restaurants", {
  meal: "main_dessert",
  quantity: 2,
});
const [main, sweet] = quoteMeal.meals[0].lines;
const pair = {
  operation: "meal",
  meal: "main_dessert",
  quantity: 2,
  dish_id: main.id,
  companion_id: sweet.id,
  expected_version: 0,
};
await assert.rejects(
  run(id, "add_to_cart", { ...pair, max_price: quoteMeal.meals[0].total - 1 }),
  /BUDGET_EXCEEDED/,
);
await assert.rejects(
  run(id, "add_to_cart", {
    ...pair,
    allergens: ["dairy"],
    companion_id: "D0153",
    quantity: 1,
  }),
  /ALLERGEN_CONFLICT/,
);
assert.equal((await run(id, "view_cart", {})).total, 0);
await run(id, "add_to_cart", pair);
const first = await run(id, "preview_order", {});
items[sweet.restaurant_id].is_open = false;
await assert.rejects(run(id, "place_order", first), /RESTAURANT_CLOSED/);
items[sweet.restaurant_id].is_open = true;
const placed = await run(id, "place_order", first);
await run(id, "cancel_order", { order_id: placed.order_id });
await assert.rejects(
  run(id, "add_to_cart", { operation: "continue_meal" }),
  /NO_PENDING_MEAL/,
);
const same = await account(500);
const side = (
  await run(same, "search_restaurants", { meal: "main_side", quantity: 1 })
).meals[0];

// Check delivery time before mutation and force an error on the second edit to prove rollback.
const large = await account(100000);
const a = side.lines[0].id,
  b = side.lines[1].id;
await assert.rejects(
  run(large, "add_to_cart", {
    operation: "meal",
    meal: "main_side",
    dish_id: a,
    companion_id: b,
    quantity: 1,
    max_eta_minutes: 1,
    expected_version: 0,
  }),
  /ETA_EXCEEDED/,
);
assert.equal((await run(large, "view_cart", {})).total, 0);
const { change } = await import("../src/storage/db.js");
const { edit } = await import("../src/commerce/commerce.js");
await assert.rejects(
  change(large, async (state) => {
    edit(state, { dish_id: a, quantity: 1 });
    edit(state, { dish_id: b, quantity: 101 });
  }),
  /QUANTITY_LIMIT/,
);
assert.deepEqual((await run(large, "view_cart", {})).lines, []);
for (const amount of [2000, 2001]) {
  const accountId = await account(3000);
  const price = items.D2114.price;
  try {
    items.D2114.price = amount;
    await run(accountId, "add_to_cart", { dish_id: "D2114" });
    const q = await run(accountId, "preview_order", {});
    const r = await run(accountId, "place_order", q);
    assert.equal(
      r.status,
      amount === 2000 ? "PLACED" : "SECOND_APPROVAL_REQUIRED",
    );
  } finally {
    items.D2114.price = price;
  }
}
console.log(
  "PASS: 16 exhaustive optimizer comparisons, rollback, spend boundary, closure and cancellation",
);
const { inviteOwner } = await import("../src/storage/db.js");
const code = secret();
await sql("insert into invites values($1,$2,$3)", [
  code,
  uid,
  Date.now() + 60000,
]);
assert.equal(await inviteOwner(code), uid);
await sql("update invites set expires=$1 where code=$2", [Date.now(), code]);
assert.equal(await inviteOwner(code), undefined);
console.log("PASS expired group invite is rejected");
export {};
