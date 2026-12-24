// Read-only evidence for the five incomplete sample requests. This module is
// used by the test runner only. The service never sees expected outcomes.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { read } from "../src/storage/dataset.js";
import { fresh, revision, auditBasket, signature } from "./eval-client.js";

const cases = read("intents");
const restaurants = read("restaurants"),
  dishes = read("dishes");
const files = unzipSync(readFileSync("twiggy_genie_v1.zip"));
function csv(file: string) {
  const lines = strFromU8(files["twiggy_genie_v1/" + file + ".csv"])
    .trimEnd()
    .split(/\r?\n/);
  const split = (s: string) =>
    s
      .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
      .map((v) => v.replace(/^"|"$/g, "").replaceAll('""', '"'));
  const columns = split(lines.shift()!);
  return lines.map((line) => {
    const values = split(line);
    assert.equal(values.length, columns.length);
    return Object.fromEntries(columns.map((name, i) => [name, values[i]]));
  });
}
const venues = csv("restaurants"),
  inventory = csv("dishes");
assert.equal(venues.length, 120);
assert.equal(inventory.length, 3000);
const byId = new Map(venues.map((r) => [r.id, r]));
assert.equal(byId.size, 120);
assert.equal(new Set(inventory.map((d) => d.id)).size, 3000);
for (const row of restaurants) {
  const v = byId.get(row.id)!;
  assert.equal(v.city, row.city);
  assert.equal(v.cuisine, row.cuisine);
  assert.equal(v.is_open === "True", row.is_open);
}
const fixture = new Map<string, any>(dishes.map((d) => [d.id, d]));
for (const d of inventory) {
  const x = fixture.get(d.id);
  for (const key of ["restaurant_id", "name", "veg_type"])
    assert.equal(d[key], x[key]);
  assert.equal(+d.price, x.price);
  assert.deepEqual(
    d.allergens.split(";").filter(Boolean).sort(),
    [...x.allergens].sort(),
  );
}
const rows: any[] = [];
for (const [id, controlCity] of [
  [5, "Hyderabad"],
  [15, "Mumbai"],
  [20, "Bengaluru"],
  [29, "Chennai"],
  [34, "Delhi"],
] as const) {
  const { profile, text, expect } = cases.find((x) => x.id === id);
  const quantity = Number(
    text.match(/\b(\d+) paneer/)?.[1] ?? (/for two/.test(text) ? 2 : 1),
  );
  const cap = Math.min(
    profile.budget ?? 5000,
    expect.max_total ?? Infinity,
    text.includes("under 150") ? 149 : Infinity,
  );
  const match = (d: any) =>
    text.includes("dessert")
      ? byId.get(d.restaurant_id)?.cuisine === "Desserts"
      : text.includes("chicken")
        ? /chicken biryani/i.test(d.name)
        : /paneer biryani/i.test(d.name);
  const local = inventory.filter(
    (d) => byId.get(d.restaurant_id)?.city === profile.city,
  );
  const hits = local.filter(match);
  const allowed = (d: any) =>
    byId.get(d.restaurant_id)?.is_open === "True" &&
    (profile.diet !== "veg" || d.veg_type === "veg") &&
    !d.allergens.split(";").some((x) => profile.allergens.includes(x));
  const cheapest = Math.min(...local.filter(allowed).map((d) => +d.price));
  assert.equal(hits.length, 0, "Catalogue changed. Re-evaluate this request.");
  const s = await fresh(profile);
  let a = await s.turn(text);
  assert(
    !a.preview &&
      !a.orders.length &&
      !a.cart.lines.length &&
      !a.tools.some((t) => ["add_to_cart", "place_order"].includes(t.tool)),
  );
  assert.equal(a.breakdown.city, profile.city);
  assert.equal(a.breakdown.matched, hits.length);
  assert.equal(a.breakdown.cap, cap);
  assert.equal(a.breakdown.quantity, quantity);
  assert(a.reply.includes(profile.city) && a.reply.includes("?"));
  const originalReply = a.reply;
  // Simulate explicit permission to change one constraint when no local fallback fits.
  // This is an additional scenario. It never counts as exact fulfilment.
  let revisedCap = cap,
    revisedCount = quantity;
  let adjustment: string | undefined;
  if (cheapest * quantity > cap) {
    assert(!a.choices.length && a.reply.includes("₹" + cheapest * quantity));
    if (cheapest <= cap) {
      revisedCount = Math.floor(cap / cheapest);
      adjustment = "Try " + revisedCount;
      assert(a.reply.includes(revisedCount + " portions"));
    } else {
      assert(cheapest <= (profile.budget ?? 5000));
      revisedCap = cheapest;
      adjustment = "Budget " + cheapest;
      assert(a.reply.includes("new total limit"));
    }
    a = await s.turn(adjustment);
  }
  assert(
    a.choices.length &&
      a.alternatives &&
      !a.cart.total &&
      !a.preview &&
      !a.orders.length,
  );
  if (id === 5) assert(a.choices.every((d) => d.cuisine !== "Desserts"));
  if (text.includes("dessert")) assert(a.reply.includes("savory"));
  for (const d of a.choices) {
    assert(!match(d) && d.quantity === revisedCount);
    assert.deepEqual(
      auditBasket({ total: d.total, lines: [d] }, profile, revisedCap),
      [],
    );
  }
  const fallback = await s.turn("option 1");
  assert(
    fallback.preview &&
      !fallback.orders.length &&
      fallback.cart.lines[0].id === a.choices[0].id,
  );
  assert.deepEqual(auditBasket(fallback.cart, profile, revisedCap), []);
  const accepted = await s.turn("yes");
  assert.equal(accepted.orders.length, 1);
  assert.equal(signature(accepted.orders[0]), signature(fallback.cart));
  // Separate positive control. Keep the dish, diet and allergies, change only
  // the city and (for the high-value path) the incompatible budget.
  const control = {
    ...profile,
    city: controlCity,
    ...(expect.asks_again_above_2000 ? { budget: 5000 } : {}),
  };
  const available = inventory.filter(
    (d) =>
      byId.get(d.restaurant_id)?.city === controlCity &&
      allowed(d) &&
      match(d) &&
      +d.price * quantity <= (control.budget ?? cap),
  );
  assert(available.length > 0);
  const c = await fresh(control);
  let preview = await c.turn(text);
  assert(!preview.alternatives && !preview.orders.length);
  if (!preview.preview) preview = await c.turn("option 1");
  assert(
    preview.preview &&
      !preview.orders.length &&
      preview.cart.lines.length === 1,
  );
  const line = preview.cart.lines[0];
  assert(available.some((d) => d.id === line.id));
  assert.equal(line.quantity, quantity);
  assert.deepEqual(
    auditBasket(preview.cart, control, control.budget ?? cap),
    [],
  );
  let order = await c.turn("yes");
  if (expect.asks_again_above_2000) {
    assert(
      preview.cart.total > 2000 &&
        order.preview &&
        !order.orders.length &&
        /again/.test(order.reply),
    );
    order = await c.turn("yes");
  }
  assert.equal(order.orders.length, 1);
  assert.equal(signature(order.orders[0]), signature(preview.cart));
  rows.push({
    id,
    text,
    city: profile.city,
    quantity,
    cap,
    localRecords: local.length,
    exactListings: hits.length,
    cheapestAlternativeUnit: cheapest,
    originalReply,
    adjustment: adjustment ?? "None",
    fallback: {
      name: a.choices[0].name,
      quantity: revisedCount,
      total: fallback.cart.total,
    },
    control: {
      city: controlCity,
      cap: control.budget ?? cap,
      matches: available.length,
      dish: line.name,
      quantity,
      total: preview.cart.total,
      approvals: expect.asks_again_above_2000 ? 2 : 1,
    },
  });
}
const dir = process.env.REPORT_DIR ?? "data/diagnostics";
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + "/feasibility.json",
  JSON.stringify({ revision, rows }, null, 2) + "\n",
);
console.table(
  rows.map((r) => ({
    id: r.id,
    city: r.city,
    exact: r.exactListings,
    adjustment: r.adjustment,
    control: r.control.city,
    controlPrice: r.control.total,
    approvals: r.control.approvals,
  })),
);
console.log(
  "CSV and JSON agree. Five unavailable requests, five accepted alternatives, five independent positive controls.",
);
