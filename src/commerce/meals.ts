import { z } from "zod";

// The published dataset has cuisines, not courses. Keep our course policy explicit.
export const mealType = z.enum(["main_dessert", "main_side", "mains"]);
type Kind = z.infer<typeof mealType>;
type Dish = {
  id: string;
  name: string;
  restaurant_id: string;
  restaurant: string;
  price: number;
  eta: number;
  rating: number;
  cuisine: string;
};
export function course(d: Dish) {
  if (d.cuisine === "Desserts") return "dessert";
  if (
    /medu vada|bhel puri|pani puri|sprouts chaat|jeera rice|veg manchurian|chilli paneer/i.test(
      d.name,
    )
  )
    return "side";
  return "main";
}
export function validPair(first: Dish, second: Dish, kind: Kind) {
  return (
    course(first) === "main" &&
    course(second) === (kind === "main_dessert" ? "dessert" : "side") &&
    (first.restaurant_id === second.restaurant_id || kind === "main_dessert")
  );
}
export type MealInput = {
  meal: Kind;
  quantity: number;
  max_price: number;
  max_eta_minutes?: number;
  query?: string;
};
export function planMeals(eligible: Dish[], a: MealInput) {
  const mains = eligible.filter(
    (d) =>
      course(d) === "main" &&
      (!a.query || d.name.toLowerCase().includes(a.query.toLowerCase())),
  );
  const partners = eligible.filter(
    (d) => course(d) === (a.meal === "main_dessert" ? "dessert" : "side"),
  );
  type Option = {
    lines: Dish[];
    total: number;
    eta: number;
    rating: number;
    split: boolean;
  };
  let pairs = 0,
    inTime = 0,
    minTotal = Infinity,
    fastest = Infinity,
    count = 0;
  const best: Partial<
    Record<"Lowest price" | "Fastest" | "Top rated", Option>
  > = {};
  // Retain three extrema, never the whole Cartesian product.
  function consider(x: Dish, y?: Dish) {
    pairs++;
    const eta = Math.max(x.eta, y?.eta ?? 0);
    const total = (x.price + (y?.price ?? 0)) * a.quantity;
    fastest = Math.min(fastest, eta);
    if (eta > (a.max_eta_minutes ?? Infinity)) return;
    inTime++;
    minTotal = Math.min(total, minTotal);
    if (total > a.max_price) return;
    count++;
    const rating = y ? (x.rating + y.rating) / 2 : x.rating;
    const choice = {
      lines: y ? [x, y] : [x],
      total,
      eta,
      rating,
      split: !!y && y.restaurant_id !== x.restaurant_id,
    };
    const cheap = best["Lowest price"],
      quick = best.Fastest,
      top = best["Top rated"];
    if (
      !cheap ||
      total < cheap.total ||
      (total === cheap.total && eta < cheap.eta)
    )
      best["Lowest price"] = choice;
    if (!quick || eta < quick.eta || (eta === quick.eta && total < quick.total))
      best.Fastest = choice;
    if (
      !top ||
      rating > top.rating ||
      (rating === top.rating && total < top.total)
    )
      best["Top rated"] = choice;
  }
  for (const main of mains) {
    if (a.meal === "mains") consider(main);
    else
      for (const partner of partners)
        if (validPair(main, partner, a.meal)) consider(main, partner);
  }
  const unique = new Map<string, Option & { labels: string[] }>();
  for (const [label, option] of Object.entries(best)) {
    const id = option.lines.map((d) => d.id).join("/");
    if (!unique.has(id)) unique.set(id, { ...option, labels: [] });
    unique.get(id)!.labels.push(label);
  }
  const meals = [...unique.values()].map((x) => ({
    ...x,
    quantity: a.quantity,
    remaining: a.max_price - x.total,
  }));
  let explanation = "";
  if (!mains.length)
    explanation =
      "No matching main is available at an open restaurant under your dietary and spice constraints.";
  else if (!pairs)
    explanation =
      a.meal === "main_dessert"
        ? "No eligible dessert is available in your city."
        : "No eligible main and side share an open restaurant.";
  else if (!inTime)
    explanation =
      "The fastest eligible meal takes " +
      fastest +
      " minutes per delivery, above your " +
      a.max_eta_minutes +
      " minute limit.";
  else if (!count)
    explanation =
      "The cheapest eligible combination for " +
      a.quantity +
      " costs ₹" +
      minTotal +
      ", ₹" +
      (minTotal - a.max_price) +
      " above your ₹" +
      a.max_price +
      " limit.";
  return {
    meals,
    count,
    dishes: [],
    meal_stats: {
      mains: mains.length,
      pairs,
      inTime,
      cap: a.max_price,
      minimum: Number.isFinite(minTotal) ? minTotal : null,
    },
    explanation,
  };
}
