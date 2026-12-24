import { optimize } from "./group-choice.js";
import { mealType, planMeals, validPair, course } from "./meals.js";
import { pairRequest, comparePair } from "./pairs.js";
import { rank } from "../agent/rank.js";
import { personalize } from "./taste.js";
import { z } from "zod";
import {
  profile,
  items,
  menu,
  centres,
  change,
  secret,
  hash,
  order,
  sql,
  stateFor,
} from "../storage/db.js";
const num = z.number().int().positive();
const id = z.string().min(1).max(128);
const rules = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(id).optional(),
  max_price: num.optional(),
  max_eta_minutes: num.optional(),
  min_spice: z.number().int().min(0).max(5).optional(),
  max_spice: z.number().int().min(0).max(5).optional(),
});
export const guestList = z
  .array(
    profile
      .pick({ diet: true, allergens: true, budget: true })
      .extend({ chicken: z.boolean().optional() }),
  )
  .min(1)
  .max(7);
const filters = rules.extend({
  city: id.optional(),
  meal: mealType.optional(),
  restaurant_id: id.optional(),
  for_cart: z.boolean().optional(),
  sort: z.enum(["fastest", "cheapest", "rating"]).optional(),
  offset: z.number().int().min(0).max(3000).optional(),
  meaning: z.string().max(600).optional(),
  alternative_for: z.string().max(100).optional(),
  query: z.string().max(100).optional(),
  cuisine: id.optional(),
  min_rating: z.number().optional(),
  quantity: num.max(100).optional(),
  limit: num.max(50).optional(),
});
export const specs: any = {
  search_restaurants: [
    "Search dish names and cuisines, or supply an exact numbered restaurant name. Get eligible dishes and a filter breakdown. Optional sort is cheapest, fastest or rating. Use offset for more results. Set meal for combination search, quantity per course, max_price for the combined INR cap. Split meals need two separate approvals. For a read-only group comparison supply friends with each diet, allergens and budget plus optional chicken requirement. max_price covers everyone including the host. Host restrictions apply to every line. Set pair to two named queries with separate quantities for single-restaurant combinations. Pass dietary restrictions again when adding. With the user's permission, personalized=true ranks eligible dishes by recent delivered personal orders and returns an explanation. Use usual=true to look up the first dish of the latest delivered personal order, rechecked against current restrictions.",
    filters.extend({
      friends: guestList.optional(),
      host_chicken: z.boolean().optional(),
      host_diet: profile.shape.diet.optional(),
      usual: z.boolean().optional(),
      personalized: z.boolean().optional(),
      pair: pairRequest.optional(),
    }),
  ],
  get_menu: [
    "List eligible dishes. Pass replace_dish_id to compare hypothetical cart totals and ETAs. For a named replacement or a hold with can_replace, set allow_restaurant_change to include other venues only in a single-line personal cart. For a partial swap pass replace_quantity to remove and quantity to add. Show any venue change before selection. Use returned version as expected_version on swap.",
    filters.extend({
      restaurant_id: id,
      replace_dish_id: id.optional(),
      replace_quantity: num.max(100).optional(),
      allow_restaurant_change: z.boolean().optional(),
    }),
  ],
  add_to_cart: [
    "Add one item or set quantity, remove, clear or swap. Supply request restrictions on adds. For a new cart-wide limit or exclusion use operation restrict. This invalidates previews. Read hold before reviewing. On refusal, dismiss_preview revokes all approval IDs without clearing the cart. On a hold reduce quantities, remove or clear. If can_replace is true you may also swap after a get_menu quote using its version and the same quantity. The new basket must pass every check. For swap specify replace_dish_id. For a partial swap in a personal cart supply replace_quantity for the old portions, quantity for the new portions, and the quoted expected_version. For a quoted pair use operation pair with dish_id, quantity, companion_id, companion_quantity, expected_version and restrictions. For a quoted meal send operation meal, meal type, main dish_id, companion_id, quantity, expected_version and restrictions. After a split main is placed, use continue_meal for a second preview only on request.",
    rules.extend({
      dish_id: id.optional(),
      quantity: num.max(100).optional(),
      meal: mealType.optional(),
      companion_id: id.optional(),
      companion_quantity: num.max(100).optional(),
      unverified_exclusion: z.boolean().optional(),
      clarify_allergens: z
        .array(
          z.enum([
            "dairy",
            "egg",
            "gluten",
            "peanut",
            "shellfish",
            "soy",
            "tree_nut",
          ]),
        )
        .min(1)
        .max(7)
        .optional(),
      unverified_condition: z.boolean().optional(),
      operation: z
        .enum([
          "add",
          "set",
          "swap",
          "remove",
          "restrict",
          "clear",
          "meal",
          "pair",
          "continue_meal",
          "dismiss_meal",
          "dismiss_preview",
        ])
        .optional(),
      replace_dish_id: id.optional(),
      replace_quantity: num.max(100).optional(),
      expected_version: z.number().int().nonnegative().optional(),
    }),
  ],
  view_cart: ["Read the current cart and total.", z.object({})],
  preview_order: [
    "Validate the cart and show the total. Wait for explicit user approval before placing.",
    z.object({}),
  ],
  place_order: [
    "Only after explicit user approval. If SECOND_APPROVAL_REQUIRED ask the user again and supply both IDs.",
    z.object({ confirmation_id: id, second_confirmation_id: id.optional() }),
  ],
  track_order: ["Read status of an owned order.", z.object({ order_id: id })],
  cancel_order: [
    "Cancel an owned order before preparation.",
    z.object({ order_id: id }),
  ],
};
function demand(ok: any, message: string) {
  if (!ok) throw Error(message);
}
function norm(s: string) {
  return s
    .trim()
    .toLowerCase()
    .replace(/[ -]/g, "_")
    .replace(/^(peanut|tree_nut|egg)s$/, "$1")
    .replace(/^milk$/, "dairy");
}
export function eligible(d: any, p: any, a: any = {}) {
  const r = items[d.restaurant_id];
  if (r.city !== p.city) return "CITY_MISMATCH";
  if (!r.is_open) return "RESTAURANT_CLOSED";
  for (const diet of [p.diet, a.diet]) {
    if (
      (diet === "jain" && (!d.jain_friendly || d.veg_type !== "veg")) ||
      (diet === "veg" && d.veg_type !== "veg") ||
      (diet === "eggetarian" && d.veg_type === "nonveg")
    )
      return "DIET_CONFLICT";
  }
  for (const raw of [...p.allergens, ...(a.allergens || [])]) {
    const x = norm(raw);
    if (
      ![
        "dairy",
        "egg",
        "gluten",
        "peanut",
        "shellfish",
        "soy",
        "tree_nut",
      ].includes(x)
    )
      return "UNKNOWN_ALLERGEN";
    if (d.allergens.includes(x) || (x === "egg" && d.veg_type === "egg"))
      return "ALLERGEN_CONFLICT";
  }
  if (d.spice_level < (a.min_spice ?? 0) || d.spice_level > (a.max_spice ?? 5))
    return "SPICE_CONFLICT";
}
function detail(d: any, p: any) {
  const r = items[d.restaurant_id],
    c = centres[p.city],
    lat = p.lat ?? c.lat,
    lng = p.lng ?? c.lng;
  const rad = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(rad(lat - r.lat) / 2) ** 2 +
    Math.cos(rad(lat)) *
      Math.cos(rad(r.lat)) *
      Math.sin(rad(lng - r.lng) / 2) ** 2;
  const travel = Math.ceil(6371 * 2 * Math.asin(Math.sqrt(h)) * 3);
  return {
    ...d,
    dish_id: d.id,
    restaurant: r.name,
    restaurant_rating: r.rating,
    cuisine: r.cuisine,
    travel,
    eta: d.prep_minutes + travel,
  };
}
// Index references to immutable catalogue identities. Check the live restaurant,
// profile, active rules and current distance on every request.
const menusByCity = new Map<string, any[]>(),
  menusByVenue = new Map<string, any[]>();
for (const d of menu) {
  const id = d.restaurant_id,
    city = items[id].city;
  if (!menusByCity.has(city)) menusByCity.set(city, []);
  if (!menusByVenue.has(id)) menusByVenue.set(id, []);
  menusByCity.get(city)!.push(d);
  menusByVenue.get(id)!.push(d);
}
export async function search(
  p: any,
  a: any,
  state?: any,
  usualDish?: string,
  history: any[][] = [],
) {
  if (a.city)
    demand(
      a.city.trim().toLowerCase() === p.city.toLowerCase(),
      "CITY_MISMATCH",
    );
  const results: any[] = [];
  const lines = state ? cart(state).lines : [];
  const current = a.for_cart && lines.length ? lines : [];
  const spent = current.reduce((n, d) => n + d.price * d.quantity, 0);
  const constraints = current.length || state?.restricted ? state.rules : {};
  const cap = Math.min(
    p.budget,
    a.max_price ?? Infinity,
    constraints.max_price ?? Infinity,
  );
  const minutes = Math.min(
    a.max_eta_minutes ?? Infinity,
    constraints.max_eta_minutes ?? Infinity,
  );
  const quantity = a.quantity ?? 1;
  const stats = {
    city: p.city,
    profile_budget: p.budget,
    matched: 0,
    open: 0,
    diet: 0,
    allergens: 0,
    preferences: 0,
    budget: 0,
    eta: 0,
    cap,
    spent,
    quantity,
    minutes: Number.isFinite(minutes) ? minutes : null,
    cheapest: null as number | null,
    fastest: null as number | null,
    unknown: false,
    restaurant: current[0]?.restaurant ?? null,
  };
  const mealDishes: any[] = [];
  const query = a.query?.toLowerCase();
  const venue = a.restaurant_id ?? current[0]?.restaurant_id;
  const pool = venue ? menusByVenue.get(venue) : menusByCity.get(p.city);
  for (const d of pool ?? []) {
    const r = items[d.restaurant_id];
    if (
      (a.usual && d.id !== usualDish) ||
      r.city !== p.city ||
      (a.restaurant_id && a.restaurant_id !== r.id) ||
      (current.length && r.id !== current[0].restaurant_id)
    )
      continue;
    if (a.cuisine && !r.cuisine.toLowerCase().includes(a.cuisine.toLowerCase()))
      continue;
    if (
      !a.meal &&
      query &&
      (/ \d+$/.test(query)
        ? r.name.toLowerCase() !== query
        : !(d.name + " " + r.cuisine).toLowerCase().includes(query))
    )
      continue;
    stats.matched++;
    if (!r.is_open) continue;
    stats.open++;
    const x = detail(d, p);
    const rules =
      a.meal && course(x) !== "main"
        ? { ...a, max_spice: undefined, min_spice: undefined }
        : a;
    const reasons = [eligible(d, p, rules), eligible(d, p, constraints)];
    if (reasons.includes("DIET_CONFLICT")) continue;
    stats.diet++;
    if (reasons.includes("UNKNOWN_ALLERGEN")) stats.unknown = true;
    if (
      reasons.some(
        (reason) =>
          reason === "ALLERGEN_CONFLICT" || reason === "UNKNOWN_ALLERGEN",
      )
    )
      continue;
    stats.allergens++;
    if (reasons.some(Boolean) || r.rating < (a.min_rating ?? 0)) continue;
    stats.preferences++;
    if (a.meal) {
      mealDishes.push(x);
      continue;
    }
    const total = x.price * quantity;
    stats.cheapest = Math.min(stats.cheapest ?? Infinity, total + spent);
    if (total + spent > cap) continue;
    stats.budget++;
    const eta = Math.max(x.eta, ...current.map((d) => d.eta));
    stats.fastest = Math.min(stats.fastest ?? Infinity, eta);
    if (eta > minutes) continue;
    stats.eta++;
    results.push({ ...x, total, quantity });
  }
  if (a.meal) {
    demand(!lines.length, "MEAL_REQUIRES_EMPTY_CART");
    return {
      ...planMeals(mealDishes, { ...a, quantity, max_price: cap }),
      version: state?.version,
    };
  }
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
    }).format(),
  );
  const bonus = (x: any) =>
    hour < 11 && /dosa|idli|poha/i.test(x.name) ? 0.15 : 0;
  results.sort(
    (a, b) =>
      b.rating + bonus(b) - a.rating - bonus(a) ||
      a.eta - b.eta ||
      a.price - b.price ||
      a.id.localeCompare(b.id),
  );
  const ranking = await rank(a.meaning, results);
  if (a.personalized) personalize(results, history, state?.ratings);
  // Optional fallback ordering only, after every hard filter. Prefer the
  // same kind of food, then promote one example of each distinct dish.
  if (a.alternative_for && !a.sort) {
    const sweet =
      /\b(?:desserts?|rasmalai|chocolate|custard|chikki|jamun|cake|brownie|sweets?|ice cream|kulfi)\b/i.test(
        a.alternative_for,
      );
    const kind = (d: any) => Number((course(d) === "dessert") !== sweet);
    results.sort((x, y) => kind(x) - kind(y));
    const seen = new Set<string>();
    const score = new Map<string, number>();
    for (const d of results) {
      const key = d.name.split(" (")[0];
      score.set(d.id, 2 * kind(d) + Number(seen.has(key)));
      seen.add(key);
    }
    results.sort((x, y) => score.get(x.id)! - score.get(y.id)!);
  }
  // Stable sort on the entire eligible pool. Semantic rank breaks ties.
  if (a.sort === "fastest") results.sort((x, y) => x.eta - y.eta);
  if (a.sort === "cheapest") results.sort((x, y) => x.total - y.total);
  if (a.sort === "rating") results.sort((x, y) => y.rating - x.rating);
  const offset = a.offset ?? 0;
  return {
    count: results.length,
    ...(ranking ? { ranking } : {}),
    ...(a.personalized ? { personalizedOrders: history.length } : {}),
    breakdown: stats,
    version: state?.version,
    dishes: results.slice(
      offset,
      offset + (a.limit ?? (a.restaurant_id ? 25 : 8)),
    ),
  };
}
// Keep participant keys in account state. The receipt contains only aliases
// and amounts. Unassigned portions belong to the host.
type Member = { label: string; portions: Record<string, number> };
function members(s: any) {
  return Object.values(s.members ?? {}) as Member[];
}
function shareAmounts(s: any, total: number) {
  const guests = members(s)
    .map(({ label, portions }) => ({
      label,
      total: Object.entries(portions).reduce(
        (sum, [id, n]) => sum + items[id].price * n,
        0,
      ),
    }))
    .filter((x) => x.total > 0)
    .sort((a, b) => a.label.localeCompare(b.label));
  const remainder = total - guests.reduce((sum, x) => sum + x.total, 0);
  demand(remainder >= 0, "GUEST_PORTIONS");
  return [{ label: "Host", total: remainder }, ...guests];
}
function tighten(current: any, request: any, profile: any) {
  return {
    diet: ["jain", "veg", "eggetarian", "nonveg"].find(
      (d) => d === current.diet || d === request.diet,
    ),
    allergens: [
      ...new Set([...(current.allergens ?? []), ...(request.allergens ?? [])]),
    ],
    max_price: Math.min(
      current.max_price ?? profile.budget,
      request.max_price ?? profile.budget,
    ),
    max_eta_minutes: Math.min(
      current.max_eta_minutes ?? 99999,
      request.max_eta_minutes ?? 99999,
    ),
  };
}
function canReplaceHeldLine(s: any) {
  return !!(
    s.paused &&
    !s.unverified &&
    !s.conditionHold &&
    !s.pendingAllergens?.length &&
    !s.split &&
    !s.sharing &&
    !members(s).length &&
    Object.keys(s.cart).length === 1
  );
}
export function cart(s: any) {
  // Only a later restriction can leave a previously accepted line in conflict.
  // Keep these lines readable so a user can review and remove them.
  const conflicts = new Set<string>();
  const inspect = (dish: any) => {
    const reason = eligible(dish, s.profile, s.rules);
    if (!reason) return;
    if (
      !s.paused ||
      !["DIET_CONFLICT", "ALLERGEN_CONFLICT", "UNKNOWN_ALLERGEN"].includes(
        reason,
      )
    )
      throw Error(reason);
    conflicts.add(dish.id);
  };
  const lines = Object.keys(s.cart).map((id) => {
    const d = items[id];
    demand(d?.restaurant_id, "UNKNOWN_DISH");
    inspect(d);
    return { ...detail(d, s.profile), quantity: s.cart[id] };
  });
  demand(
    new Set(lines.map((x) => x.restaurant_id)).size <= 1,
    "ONE_RESTAURANT_ONLY",
  );
  const total = lines.reduce((n, x) => n + x.price * x.quantity, 0);
  const eta = Math.max(0, ...lines.map((x) => x.eta));
  const cap = Math.min(s.profile.budget, s.rules.max_price ?? Infinity);
  // The companion is a separate checkout, but its cost is already reserved.
  const remaining = cap - (s.split?.combined ?? total);
  const maxMinutes = s.rules.max_eta_minutes ?? Infinity;
  if (s.split) inspect(items[s.split.dish_id]);
  const overTime = Math.max(eta, s.split?.eta ?? 0) > maxMinutes;
  if (!s.paused) {
    demand(remaining >= 0, "BUDGET_EXCEEDED");
    demand(!overTime, "ETA_EXCEEDED");
  }
  const issues: string[] = [];
  if (s.pendingAllergens?.length)
    issues.push(
      "Clarify whether to exclude " +
        s.pendingAllergens.join(" and ") +
        ". Specify the exclusions or clear the cart.",
    );
  if (s.conditionHold)
    issues.push(
      "Unverified checkout condition. Clear the cart and restate the limits before ordering.",
    );
  if (s.unverified)
    issues.push(
      "The catalogue cannot verify this exclusion. Clear the cart and start again.",
    );
  if (conflicts.size) {
    const names = [...conflicts].map((id) => items[id].name).join(", ");
    issues.push(
      "Your new restrictions rule out " +
        names +
        (canReplaceHeldLine(s)
          ? ". Choose a replacement or remove the dish."
          : ". Remove the affected items or clear the cart."),
    );
  }
  if (remaining < 0)
    issues.push(
      "The order exceeds your new limit by ₹" +
        -remaining +
        ". Reduce the quantity or remove an item.",
    );
  if (overTime)
    issues.push(
      "Delivery exceeds your new " +
        maxMinutes +
        " minute limit. Remove slower items or clear the cart.",
    );
  return {
    ...(issues.length
      ? {
          hold: {
            message: issues.join(" "),
            dish_ids: [...conflicts],
            can_replace: canReplaceHeldLine(s),
          },
        }
      : {}),
    lines,
    total,
    eta,
    version: s.version,
    limits: {
      cap,
      remaining: Math.max(0, remaining),
      diet: ["jain", "veg", "eggetarian", "nonveg"].find(
        (d) => d === s.rules.diet || d === s.profile.diet,
      ),
      excludes: [
        ...new Set<string>(
          [...s.profile.allergens, ...(s.rules.allergens ?? [])].map(norm),
        ),
      ].sort(),
      ...(s.rules.max_eta_minutes < 99999
        ? { minutes: s.rules.max_eta_minutes }
        : {}),
    },
    ...(s.restricted && !lines.length ? { retained_limits: true } : {}),
    ...(s.sharing || members(s).length
      ? {
          shares: shareAmounts(s, total),
          groupLocked: !!s.groupLocked,
          sharing: !!s.sharing,
        }
      : {}),
    ...(s.split ? { split: s.split } : {}),
    ...(s.next ? { next: s.next } : {}),
  };
}
export function edit(s: any, a: any) {
  demand(
    a.expected_version === undefined || a.expected_version === s.version,
    "STALE_CART",
  );
  const op = a.operation || "add",
    key = a.dish_id,
    n = a.quantity ?? 1;
  if (op === "dismiss_preview") {
    // A refusal applies to both approval stages and to every client for this
    // account. Keep group edits locked until the host explicitly reopens.
    delete s.preview;
    return cart(s);
  }
  if (op === "restrict") {
    demand(
      a.diet ||
        a.allergens?.length ||
        a.max_price ||
        a.max_eta_minutes ||
        a.unverified_exclusion ||
        a.unverified_condition ||
        a.clarify_allergens?.length,
      "MISSING_RESTRICTION",
    );
    // Even after the last conflicting dish is removed, its replacement
    // belongs to this order until explicit clear or successful checkout.
    delete s.next;
    s.restricted = true;
    s.rules = tighten(s.rules, a, s.profile);
    s.paused = true;
    // A clarification survives reloads and other clients. Only a matching
    // explicit exclusion or a cart reset can retire it. Keep unrelated holds.
    if (s.pendingAllergens || a.clarify_allergens) {
      const pending = new Set<string>([
        ...(s.pendingAllergens ?? []),
        ...(a.clarify_allergens ?? []),
      ]);
      for (const tag of a.allergens ?? []) pending.delete(norm(tag));
      if (pending.size) s.pendingAllergens = [...pending];
      else delete s.pendingAllergens;
    }
    if (a.unverified_condition) s.conditionHold = true;
    if (a.unverified_exclusion) s.unverified = true;
    if (s.split) {
      s.split.rules = tighten(s.split.rules, a, s.profile);
      s.split.rules.max_price = Math.min(
        s.split.rules.max_price,
        s.rules.max_price - (s.split.combined - s.split.total),
      );
    }
    s.version++;
    delete s.preview;
    const result = cart(s);
    if (!result.hold) delete s.paused;
    return result;
  }
  const resolving =
    op === "swap" &&
    canReplaceHeldLine(s) &&
    a.expected_version !== undefined &&
    s.cart[a.replace_dish_id] === n &&
    key !== a.replace_dish_id;
  if (s.paused)
    demand(
      resolving ||
        op === "clear" ||
        op === "remove" ||
        (op === "set" && n < s.cart[key]),
      "CHECKOUT_PAUSED",
    );
  if (op === "dismiss_meal") {
    demand(s.next, "NO_PENDING_MEAL");
    delete s.next;
    s.version++;
    return cart(s);
  }
  if (op === "continue_meal") {
    demand(s.next && !Object.keys(s.cart).length, "NO_PENDING_MEAL");
    const next = s.next;
    demand(next.city === s.profile.city, "STALE_CART");
    const result = edit(s, {
      ...next.rules,
      dish_id: next.dish_id,
      quantity: next.quantity,
    });
    demand(result.total === next.total, "STALE_CART");
    return result;
  }
  if (op === "pair") {
    demand(!Object.keys(s.cart).length, "MEAL_REQUIRES_EMPTY_CART");
    demand(
      a.expected_version !== undefined &&
        a.companion_quantity &&
        a.quantity &&
        key !== a.companion_id,
      "INVALID_MEAL",
    );
    // Both edits happen under the same row lock. No intermediate write.
    const working = structuredClone(s);
    edit(working, { ...a, operation: "add" });
    const result = edit(working, {
      ...a,
      expected_version: working.version,
      operation: "add",
      dish_id: a.companion_id,
      quantity: a.companion_quantity,
    });
    // Commit the complete state, including invalidation of an old preview.
    for (const k of Object.keys(s)) if (!Object.hasOwn(working, k)) delete s[k];
    Object.assign(s, working);
    return result;
  }
  if (op === "meal") {
    demand(!Object.keys(s.cart).length, "MEAL_REQUIRES_EMPTY_CART");
    demand(a.expected_version !== undefined && a.meal, "INVALID_MEAL");
    const second = items[a.companion_id];
    demand(items[key]?.restaurant_id, "UNKNOWN_DISH");
    const first = detail(items[key], s.profile);
    demand(course(first) === "main", "INVALID_MEAL");
    if (a.meal === "mains") return edit(s, { ...a, operation: "add" });
    demand(second?.restaurant_id, "UNKNOWN_DISH");
    const other = detail(second, s.profile);
    demand(validPair(first, other, a.meal), "INVALID_MEAL");
    const extra = tighten(s.rules, a, s.profile);
    const cap = Math.min(s.profile.budget, extra.max_price);
    const combined = (first.price + other.price) * n;
    demand(combined <= cap, "BUDGET_EXCEEDED");
    const conflict = eligible(second, s.profile, extra);
    if (conflict) throw Error(conflict);
    demand(other.eta <= extra.max_eta_minutes, "ETA_EXCEEDED");
    edit(s, { ...a, operation: "add" });
    if (other.restaurant_id === first.restaurant_id)
      return edit(s, { ...extra, dish_id: other.id, quantity: n });
    s.split = {
      city: s.profile.city,
      dish_id: other.id,
      name: other.name,
      restaurant: other.restaurant,
      quantity: n,
      eta: other.eta,
      total: n * other.price,
      combined,
      rules: { ...extra, max_price: cap - first.price * n },
    };
    return cart(s);
  }
  // A manual change cancels the follow-up suggestion, never an already placed order.
  delete s.next;
  delete s.split;
  if (op === "clear") {
    delete s.restricted;
    s.cart = {};
    delete s.members;
    delete s.sharing;
    delete s.groupLocked;
  } else {
    demand(/^D\d{4}$/.test(key) && items[key], "UNKNOWN_DISH");
    if (op === "remove") {
      delete s.cart[key];
      for (const person of members(s)) delete person.portions[key];
    } else {
      if (op === "set")
        demand(
          n >= members(s).reduce((a, p) => a + (p.portions[key] || 0), 0),
          "GUEST_PORTIONS",
        );
      if (op === "swap") {
        demand(
          !members(s).some((p) => p.portions[a.replace_dish_id]),
          "GUEST_PORTIONS",
        );
        demand(Object.hasOwn(s.cart, a.replace_dish_id), "MISSING_ORIGINAL");
        if (a.replace_quantity != null) {
          demand(
            !s.paused &&
              !s.sharing &&
              !members(s).length &&
              a.expected_version != null &&
              a.replace_quantity <= s.cart[a.replace_dish_id] &&
              key !== a.replace_dish_id,
            "INVALID_PARTIAL_SWAP",
          );
          s.cart[a.replace_dish_id] -= a.replace_quantity;
        }
        if (a.replace_quantity == null || !s.cart[a.replace_dish_id])
          delete s.cart[a.replace_dish_id];
      }
      s.rules = tighten(s.rules, a, s.profile);
      const conflict = eligible(items[key], s.profile, a);
      if (conflict) throw Error(conflict);
      s.cart[key] = (op === "set" ? 0 : s.cart[key] || 0) + n;
      demand(s.cart[key] <= 100, "QUANTITY_LIMIT");
    }
  }
  if (!Object.keys(s.cart).length && !s.restricted) {
    s.rules = {};
    delete s.paused;
    delete s.unverified;
    delete s.conditionHold;
    delete s.pendingAllergens;
  }
  s.version++;
  delete s.preview;
  const result = cart(s);
  // A replacement can only commit if it resolves the entire hold.
  // Throwing here rolls back the transaction or discards the quote copy.
  if (resolving) demand(!result.hold, "CHECKOUT_PAUSED");
  if (!result.hold) delete s.paused;
  return result;
}
export async function run(owner: string, name: string, args: any) {
  const a = specs[name][1].parse(args);

  if (name === "get_menu" && a.replace_dish_id) {
    const s = await stateFor(owner);
    demand(!s.paused || canReplaceHeldLine(s), "CHECKOUT_PAUSED");
    const original = cart(s).lines.find((x) => x.id === a.replace_dish_id);
    demand(
      original && original.restaurant_id === a.restaurant_id,
      "MISSING_ORIGINAL",
    );
    // Price the full replacement in a copy. Keep the current venue first.
    // Never offer to move the other lines, guest portions or split meals.
    const across = !!(
      !a.replace_quantity &&
      a.allow_restaurant_change &&
      (a.query?.trim() || canReplaceHeldLine(s)) &&
      Object.keys(s.cart).length === 1 &&
      !s.sharing &&
      !members(s).length &&
      !s.split
    );
    const options = await search(s.profile, {
      ...a,
      restaurant_id: across ? undefined : a.restaurant_id,
      ...tighten(s.rules, a, s.profile),
      quantity: a.quantity ?? a.replace_quantity ?? original.quantity,
      offset: 0,
      limit: across ? menu.length : 25,
    });
    if (across)
      options.dishes.sort(
        (x, y) =>
          Number(x.restaurant_id !== original.restaurant_id) -
          Number(y.restaurant_id !== original.restaurant_id),
      );
    const dishes: any[] = [];
    for (const d of options.dishes) {
      if (d.id === original.id) continue;
      if (
        across &&
        dishes.length &&
        d.restaurant_id !== original.restaurant_id &&
        dishes[0].restaurant_id === original.restaurant_id
      )
        break;
      try {
        const proposal = edit(structuredClone(s), {
          ...a,
          operation: "swap",
          expected_version: s.version,
          replace_dish_id: original.id,
          dish_id: d.id,
          quantity: a.quantity ?? a.replace_quantity ?? original.quantity,
        });
        dishes.push({
          ...d,
          cart_total: proposal.total,
          cart_eta: proposal.eta,
        });
        if (across && dishes.length >= (a.limit ?? 25)) break;
      } catch (e: any) {
        if (
          !/^(DIET_CONFLICT|ALLERGEN_CONFLICT|BUDGET_EXCEEDED|ETA_EXCEEDED|QUANTITY_LIMIT|CHECKOUT_PAUSED)$/.test(
            e.message,
          )
        )
          throw e;
      }
    }
    return {
      count: dishes.length,
      dishes: dishes.slice(0, a.limit ?? 25),
      version: s.version,
    };
  }
  if (["search_restaurants", "get_menu"].includes(name)) {
    const s = await stateFor(owner);
    if (a.friends) {
      demand(
        !a.meal &&
          !a.pair &&
          !a.query &&
          !a.restaurant_id &&
          !a.cuisine &&
          !a.usual &&
          !a.personalized &&
          !a.quantity &&
          !a.city &&
          !a.min_rating &&
          !a.sort,
        "INVALID_SEARCH",
      );
      const groups = compareGroup(s, a.friends, a);
      return { groups, version: s.version, dishes: [], count: groups.length };
    }
    if (s.unverified && a.for_cart) throw Error("CHECKOUT_PAUSED");
    if (a.pair) {
      demand(!a.meal && !a.usual && !a.query, "INVALID_SEARCH");
      demand(!Object.keys(s.cart).length, "MEAL_REQUIRES_EMPTY_CART");
      const lists = await Promise.all(
        a.pair.map((part: any) =>
          search(
            s.profile,
            {
              ...a,
              ...part,
              limit: menu.length,
              offset: 0,
              meaning: undefined,
            },
            s,
          ),
        ),
      );
      return {
        ...comparePair(
          lists[0].dishes,
          lists[1].dishes,
          Math.min(
            a.max_price ?? Infinity,
            s.profile.budget,
            s.rules.max_price ?? Infinity,
          ),
        ),
        version: s.version,
      };
    }
    if (a.personalized) {
      demand(!a.usual && !a.meal, "INVALID_SEARCH");
      const receipts = await sql(
        "select receipt->'lines' as lines from purchases where owner=$1 and cancelled=false and placed<=$2 and placed>$3 and receipt->'shares' is null and receipt->'split' is null order by placed desc, id limit 10",
        [owner, Date.now() - 60000, s.tasteSince ?? 0],
      );
      return search(
        s.profile,
        a,
        s,
        undefined,
        receipts.map((r) => r.lines),
      );
    }
    // History is opt-in. Only the dish ID feeds the current search.
    if (a.usual) {
      demand(!a.meal, "INVALID_SEARCH");
      const [last] = await sql(
        "select receipt->'lines'->0->>'id' as dish from purchases where owner=$1 and cancelled=false and placed<=$2 and placed>$3 and receipt->'shares' is null and receipt->'split' is null order by placed desc, id limit 1",
        [owner, Date.now() - 60000, s.tasteSince ?? 0],
      );
      return search(s.profile, a, s, last?.dish);
    }
    return search(s.profile, a, s);
  }
  if (name === "view_cart") return cart(await stateFor(owner));
  return change(owner, async (s, q) => {
    if (name === "add_to_cart") {
      if (a.operation === "clear" && s.sharing)
        await q("delete from invites where owner=$1", [owner]);
      return edit(s, a);
    }
    if (name === "preview_order" || name === "place_order") {
      if (name === "preview_order" && s.sharing) s.groupLocked = true;
      const receipt = cart(s);
      demand(receipt.total, "EMPTY_CART");
      demand(!receipt.hold, "CHECKOUT_PAUSED");
      if (s.split) {
        const d = items[s.split.dish_id];
        const problem = eligible(d, s.profile, s.split.rules);
        if (problem) throw Error(problem);
        demand(d.price * s.split.quantity === s.split.total, "STALE_CART");
        demand(
          detail(d, s.profile).eta <=
            (s.split.rules.max_eta_minutes ?? Infinity),
          "ETA_EXCEEDED",
        );
      }
      const digest = hash(
        JSON.stringify({
          ...receipt,
          lines: [...receipt.lines].sort((a, b) => a.id.localeCompare(b.id)),
        }),
      );
      if (name === "preview_order") {
        const key = secret(),
          expires_at = Date.now() + 300000;
        s.preview = { key: hash(key), digest, expires_at };
        return {
          ...receipt,
          confirmation_id: key,
          expires_at,
          high_value: (receipt.split?.combined ?? receipt.total) > 2000,
        };
      }
      const p = s.preview;
      demand(
        p && p.key === hash(a.confirmation_id) && p.digest === digest,
        "INVALID_PREVIEW",
      );
      demand(p.expires_at > Date.now(), "EXPIRED_PREVIEW");
      if ((receipt.split?.combined ?? receipt.total) > 2000) {
        if (!p.second) {
          const key = secret();
          p.second = hash(key);
          return {
            status: "SECOND_APPROVAL_REQUIRED",
            second_confirmation_id: key,
            total: receipt.total,
          };
        }
        demand(
          a.second_confirmation_id &&
            p.second === hash(a.second_confirmation_id),
          "SECOND_APPROVAL_REQUIRED",
        );
      }
      const key = secret().slice(0, 16);
      const [r] = await q(
        "insert into purchases(id,owner,placed,receipt) values($1,$2,$3,$4::text::jsonb) returning *",
        [key, owner, Date.now(), JSON.stringify(receipt)],
      );
      if (s.sharing) await q("delete from invites where owner=$1", [owner]);
      edit(s, { operation: "clear" });
      if (receipt.split) s.next = { ...receipt.split, order_id: key };
      return order(r);
    }
    const [row] = await q(
      "select * from purchases where id=$1 and owner=$2 for update",
      [a.order_id, owner],
    );
    demand(row, "ORDER_NOT_FOUND");
    if (name === "cancel_order" && !row.cancelled) {
      demand(["PLACED", "ACCEPTED"].includes(order(row).status), "TOO_LATE");
      await q("update purchases set cancelled=true where id=$1", [row.id]);
      row.cancelled = true;
      if (s.next?.order_id === row.id) delete s.next;
    }
    return order(row);
  });
}
// Each member must have an eligible portion at one venue. Use the host's delivery location.
export function compareGroup(s: any, friends: any[], a: any = {}) {
  const c = cart(s);
  demand(!c.hold, "CHECKOUT_PAUSED");
  return groupPlan(s.profile, friends, {
    ...a,
    ...tighten(s.rules, a, s.profile),
  });
}
// A whole new meal comparison. It cannot change or add to an existing cart.
export function groupPlan(host: any, friends: any[], rules: any = {}) {
  const cap = Math.min(host.budget, rules.max_price ?? Infinity),
    minutes = rules.max_eta_minutes ?? 99999;
  const people = [
    {
      ...host,
      diet: rules.host_diet ?? host.diet,
      chicken: rules.host_chicken,
    },
    ...friends,
  ];
  const venues: any[][][] = [];
  for (const [id, ds] of menusByVenue) {
    const v = items[id];
    if (!v.is_open || v.city !== host.city) continue;
    const available = ds
      .filter((d) => !eligible(d, host, rules))
      .map((d) => detail(d, host))
      .filter((d) => d.eta <= minutes);
    venues.push(
      people.map((p) =>
        available.filter(
          (d) =>
            !eligible(d, { ...p, city: host.city }) &&
            d.price <= p.budget &&
            (!p.chicken || /\bchicken\b/i.test(d.name)),
        ),
      ),
    );
  }
  return optimize(venues, cap, minutes);
}
