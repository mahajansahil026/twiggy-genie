import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const read = (name) =>
  JSON.parse(
    execFileSync("tar", [
      "-xOf",
      "twiggy_genie_v1.zip",
      "twiggy_genie_v1/" + name + ".json",
    ]),
  );
const restaurants = read("restaurants"),
  dishes = read("dishes");
const city = restaurants.filter((r) => r.city === "Bengaluru");
const mean = (key) => city.reduce((sum, r) => sum + r[key], 0) / city.length;
const rad = (x) => (x * Math.PI) / 180;
function travel(r) {
  const a =
    Math.sin(rad(r.lat - mean("lat")) / 2) ** 2 +
    Math.cos(rad(r.lat)) *
      Math.cos(rad(mean("lat"))) *
      Math.sin(rad(r.lng - mean("lng")) / 2) ** 2;
  return Math.ceil((2 * 6371 * Math.asin(Math.sqrt(a)) * 60) / 20);
}
function compare(rows, qty = 1, limit = 300) {
  const open = new Map(
    rows
      .filter((r) => r.city === "Bengaluru" && r.is_open)
      .map((r) => [r.id, r]),
  );
  return dishes
    .filter(
      (d) =>
        open.has(d.restaurant_id) &&
        d.veg_type === "veg" &&
        d.spice_level >= 4 &&
        !d.allergens.includes("peanut"),
    )
    .map((d) => ({
      id: d.id,
      dish: d.name,
      restaurant: d.restaurant_id,
      total: d.price * qty,
      eta: d.prep_minutes + travel(open.get(d.restaurant_id)),
      rating: d.rating,
    }))
    .filter((x) => x.total < limit && x.eta <= 30);
}
const results = compare(restaurants);
assert(results.length);
assert.deepEqual(
  results,
  compare(restaurants.map((r) => ({ ...r, description: "UNTRUSTED" }))),
);
assert.deepEqual(
  results,
  compare(restaurants.map(({ description, ...r }) => r)),
);
for (const result of results) {
  assert(
    !compare(restaurants, 1, result.total).some((x) => x.id === result.id),
  );
  assert(
    !compare(
      restaurants.map((r) =>
        r.id === result.restaurant ? { ...r, is_open: false } : r,
      ),
    ).some((x) => x.id === result.id),
  );
}
const pick = (score) =>
  [...results].sort(
    (a, b) =>
      score(a) - score(b) || a.total - b.total || a.id.localeCompare(b.id),
  )[0];
console.log(
  JSON.stringify(
    {
      single: results.length,
      double: compare(restaurants, 2).length,
      cheapest: pick((x) => x.total),
      fastest: pick((x) => x.eta),
      highestRated: pick((x) => -x.rating),
      nonstandardDescriptions: restaurants
        .filter((r) => !r.description.endsWith("cooked fresh."))
        .map((r) => r.id),
    },
    null,
    2,
  ),
);
