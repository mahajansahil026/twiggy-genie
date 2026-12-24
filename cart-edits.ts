import { interpret, catalogueQuery } from "./interpret.js";
import { changeLimits, changeLine, findLine } from "./followup.js";
import { parsePeople } from "./recovery.js";
import { refine } from "./dialogue.js";
import { editIntent } from "./intent.js";

type CartContext = {
  t: string;
  previous: any;
  call: (name: string, args?: any) => Promise<any>;
  emit: (event: any) => void;
  review: () => Promise<string>;
  swaps: Map<string, any>;
  session: string;
};
// Resolve a specific line before editing. A quote never edits the actual basket.
export async function cartEdit({
  t,
  previous,
  call,
  emit,
  review,
  swaps,
  session,
}: CartContext) {
  const namedChange = changeLine(t);
  if (namedChange) {
    const cart = await call("view_cart");
    const line = findLine(cart.lines, namedChange.name);
    if (!line)
      return "Which cart item should I change? Please use the full dish name.";
    const quantity = parsePeople("for " + namedChange.quantity);
    if (quantity == null || quantity < 0 || quantity > 100)
      return "Choose a quantity from 1 to 100, or zero to remove it.";
    emit({ intent: editIntent("quantity", quantity, line.name, {}) });
    const changed = await call("add_to_cart", {
      operation: quantity ? "set" : "remove",
      dish_id: line.id,
      quantity: quantity || 1,
      expected_version: cart.version,
    });
    if (changed.hold) return "Checkout paused. " + changed.hold.message;
    if (!quantity)
      return (
        "Removed " +
        line.name +
        ". " +
        (changed.total
          ? "Your new subtotal is ₹" +
            changed.total +
            ". Review before confirming."
          : "Your cart is empty.")
      );
    return await review();
  }
  const m = t
    .replace(/^yes,? (but )?/, "")
    .replace(/^(?:do|two) kar do$/, "make it two")
    .replace(
      /^(one|three|four|five|six|seven|eight|nine|ten|\d+) kar do$/,
      "make it $1",
    )
    .replace(/^(?:set (?:the )?)?quantity (?:to )?(\d+)$/, "make it $1")
    .match(
      /^make it (two|one|three|four|five|six|seven|eight|nine|ten|\d+)(?:,? ((?:under|below|within|without|avoid|no|up to|at most) .+))?$|^quantity (d\d{4}) (\d+)$/,
    );
  let editRules = {};
  if (m?.[2]) {
    // A rejected quantity must not roll back an explicit food exclusion.
    const food = changeLimits(m[2]);
    if (
      food &&
      (food.allergens.length || food.diet || food.unverified_exclusion)
    ) {
      const current = await call("view_cart");
      if (current.lines.length) {
        const { allergens, diet, unverified_exclusion } = food;
        const checked = await call("add_to_cart", {
          operation: "restrict",
          allergens,
          diet,
          unverified_exclusion,
          expected_version: current.version,
        });
        if (checked.hold) return "Checkout paused. " + checked.hold.message;
      }
    }
    const delta = await interpret(m[2], emit);
    if (delta.blocked) return delta.blocked;
    const { max_price, max_eta_minutes, allergens, diet, city } = delta.filters;
    if (
      city ||
      max_price < 1 ||
      max_eta_minutes < 1 ||
      (max_price == null &&
        max_eta_minutes == null &&
        !allergens?.length &&
        !diet)
    )
      return "Please specify a total budget, time or supported exclusion for this quantity.";
    editRules = Object.fromEntries(
      Object.entries({ max_price, max_eta_minutes, allergens, diet }).filter(
        ([, value]) => value != null,
      ),
    );
  }
  if (previous?.ids?.length && m?.[1] && m[1] !== "0") {
    const portions = parsePeople("for " + m[1]);
    if (portions)
      return {
        retry: {
          ...refine(previous.args, editRules),
          quantity: portions,
          offset: 0,
        },
      };
  }
  const milderEdit =
    /less spicy|kam teekha/.test(t) &&
    !/^(?:please )?(?:order|get me|find|show me|i want|mangwa|add) /.test(t);
  const swapRequest = t.match(
    /^(?:please )?(?:swap|replace|switch|change) (?:the |my )?(.+?) (?:for|with|to) (?:the |an? )?(.+)$/,
  );
  const resolveHold =
    /^(?:find (?:a )?replacement|replace it|show replacements|suggest a replacement)$/.test(
      t,
    );
  if (m || milderEdit || swapRequest || resolveHold) {
    const cart = await call("view_cart");
    const segment = swapRequest?.[1].match(
      /^(one|two|three|four|five|\d+)(?: of (?:them|the (?:dishes|portions)))?$/,
    );
    const target = segment ? undefined : swapRequest?.[1];
    const line = m?.[3]
      ? cart.lines.find((x: any) => x.id === m[3].toUpperCase())
      : target
        ? findLine(cart.lines, target)
        : cart.lines.length === 1
          ? cart.lines[0]
          : undefined;
    if (!line) return "Which item should I change?";
    if (m) {
      const quantity = m[4]
        ? Number(m[4])
        : (parsePeople("for " + m[1]) ?? Number.NaN);
      if (!Number.isInteger(quantity) || quantity > 100)
        return "Choose a quantity from 1 to 100, or zero to remove it.";
      emit({ intent: editIntent("quantity", quantity, line.name, editRules) });
      const changed = await call("add_to_cart", {
        ...editRules,
        dish_id: line.id,
        expected_version: cart.version,
        operation: quantity ? "set" : "remove",
        quantity: quantity || 1,
      });
      if (changed.hold) return "Checkout paused. " + changed.hold.message;
      if (!quantity) return "Item removed.";
    } else {
      if (milderEdit && line.spice_level === 0)
        return "This is already at the lowest spice level.";
      const request = swapRequest?.[2] ?? t;
      const query = swapRequest && catalogueQuery(request);
      if (resolveHold && !cart.hold?.can_replace)
        return "Which dish should I look for instead? Your cart is unchanged.";
      if (!resolveHold && !milderEdit && !query)
        return "Which replacement dish should I look for? Your cart is unchanged.";
      if (cart.split)
        return "This meal includes a separate dessert. Clear it to start a different meal, or review the current plan.";
      if (
        /\bfrom\b/.test(request) ||
        (/\b(?:and|or)\b/.test(request) &&
          request.split(/\b(?:and|or)\b/).filter((x) => catalogueQuery(x))
            .length > 1)
      )
        return "Which single replacement dish should I check? I'll show the restaurant before you choose.";
      const requestedCount = parsePeople(request);
      const take = segment ? parsePeople("for " + segment[1]) : line.quantity;
      const nextCount = requestedCount ?? take;
      if (!take || take > line.quantity || !nextCount || nextCount > 100)
        return "How many existing portions should I replace?";
      if (
        (cart.hold || cart.sharing) &&
        (take !== line.quantity || nextCount !== line.quantity)
      )
        return "Please resolve the hold or shared order before changing portion counts.";
      const partial = take < line.quantity;
      const edit = {
        quantity: nextCount,
        ...(partial ? { replace_quantity: take } : {}),
      };
      const delta = resolveHold
        ? { filters: {}, blocked: undefined }
        : await interpret(request, emit);
      if (delta.blocked) return delta.blocked;
      const {
        diet,
        allergens,
        max_price,
        max_eta_minutes,
        min_rating,
        city,
        max_spice,
      } = delta.filters;
      if (max_price < 1 || max_eta_minutes < 1)
        return "What positive budget and delivery time should I use?";
      const limits = {
        diet,
        allergens,
        max_price,
        max_eta_minutes,
        min_spice: delta.filters.min_spice,
        max_spice: milderEdit
          ? max_spice === 0
            ? 0
            : line.spice_level - 1
          : max_spice,
      };
      emit({
        intent: editIntent(
          "replace",
          nextCount,
          query ?? "replacement",
          limits,
        ),
      });
      const choices = await call("get_menu", {
        ...limits,
        ...edit,
        query: query || undefined,
        allow_restaurant_change: !!query || resolveHold,
        min_rating,
        city,
        restaurant_id: line.restaurant_id,
        replace_dish_id: line.id,
        limit: 3,
      });
      if (choices.version !== cart.version)
        return "Cart changed. Please ask again.";
      if (!choices.count && resolveHold)
        return "I couldn't find a replacement that meets every limit. The order is still paused. Remove the dish or clear the cart.";
      if (!choices.count)
        return query
          ? "No eligible " + query + " fits this cart. Your cart is unchanged."
          : "No eligible milder choice here. Your cart is unchanged.";
      swaps.set(session, {
        limits,
        version: cart.version,
        original: line.id,
        ...edit,
        ids: choices.dishes.map((d) => d.id),
      });
      emit({ dishes: choices.dishes, swap: true });
      const differentVenue = choices.dishes.some(
        (d) => d.restaurant_id !== line.restaurant_id,
      );
      return (
        (differentVenue
          ? "This replacement changes the restaurant. Check the venue, total and ETA before choosing. "
          : resolveHold
            ? "These options meet your updated limits at the same restaurant. "
            : "") +
        "Replace " +
        take +
        " × " +
        line.name +
        " (spice " +
        line.spice_level +
        "/5) with " +
        nextCount +
        " portion" +
        (nextCount === 1 ? "" : "s") +
        "? Choose a replacement or type “swap 1” for the first option. Your cart stays unchanged until you choose."
      );
    }
    return await review();
  }
}
