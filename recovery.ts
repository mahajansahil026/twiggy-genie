// Filter counts are sequential: only explain the first step that reached zero.
export function explain(b: any, query: string | undefined) {
  const what = query ? "“" + query + "”" : "dish";
  const where = b.restaurant ? " at " + b.restaurant : " in " + b.city;
  const count = (n: number) => n + " " + (n === 1 ? "listing" : "listings");
  if (!b.matched) return "No local listing for " + what + where + ".";
  if (!b.open)
    return (
      "All " +
      count(b.matched) +
      " for " +
      what +
      where +
      " are at closed restaurants."
    );
  if (!b.diet)
    return (
      "None of the " + count(b.open) + " at open restaurants matches your diet."
    );
  if (!b.allergens)
    return b.unknown
      ? "The catalogue cannot verify one of your excluded allergens."
      : "Your allergen exclusions rule out all " +
          count(b.diet) +
          " that match your diet.";
  if (!b.preferences)
    return (
      "None of the " +
      count(b.allergens) +
      " meets the requested spice or rating filters."
    );
  if (!b.budget)
    return (
      "The cheapest eligible " +
      (b.spent ? "cart" : "option") +
      " for " +
      b.quantity +
      " costs ₹" +
      b.cheapest +
      ", ₹" +
      (b.cheapest - b.cap) +
      " over the ₹" +
      b.cap +
      " limit."
    );
  return (
    "The fastest of " +
    count(b.budget) +
    " within budget takes " +
    b.fastest +
    " minutes. Your limit is " +
    b.minutes +
    " minutes."
  );
}

export function parseMeal(t: string) {
  if (/\b(main|mains|meal|dinner|lunch|combo|course|khana|thali)\b/.test(t)) {
    if (/\b(no|without|skip) (dessert|sweets?)\b/.test(t)) return "mains";
    if (/dessert|sweet|meetha/.test(t)) return "main_dessert";
    if (/\bsides?\b|starter|snack/.test(t)) return "main_side";
    if (/\b(plan|combo|combination|optimi[sz]e|mains)\b/.test(t))
      return "mains";
  }
}
const units: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  ek: 1,
  do: 2,
  teen: 3,
  chaar: 4,
};
export function parsePeople(t: string) {
  const m = t.match(
    /\b(?:for|serves?)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b(?!\s*(?:min|rupees|rs\b|hours?))|\b(ek|do|teen|chaar|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:log|people|plates?|persons?|portions?)\b/,
  );
  if (m) {
    const token = m[1] ?? m[2];
    return units[token] ?? Number(token);
  }
  const order = t.match(
    /^(?:(?:please\s+)?(?:order|get me|add|i want|i would like|can i get|find|show me|bring me)\s+)?(one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|chaar|\d+)\s+(?!min|hrs?|hours?|ke andar|se kam|tak|rupees|rs\b|you\b|i\b|not\b|we\b)[a-z]/,
  );
  if (order) return units[order[1]] ?? Number(order[1]);
}
export function parsePrice(t: string) {
  const clean = t.replace(/(\d),(?=\d{3}\b)/g, "$1");
  const limits: number[] = [];
  // Read every cap. A later, stricter cap must survive interpretation.
  for (const m of clean.matchAll(
    /(?:under|below|less than|budget(?: of| is)?|within|at most|up to|no more than|not over|(?:do not|don't|must not) exceed|max(?:imum)?(?: total| price)?|tak)\s*[:=]?\s*(?:₹|rs\.?|inr)?\s*(\d+)\b(?!\s*(?:min|hours?|hrs?))|(?:₹|\brs\.?|\binr)\s*(\d+)|\b(\d+)\s*(?:ke andar|se kam|tak|rupees)/gi,
  )) {
    const amount = Number(m[1] || m[2] || m[3]);
    const strict =
      /under|below|less than|se kam/i.test(m[0]) ||
      /^\s*se kam\b/i.test(clean.slice(m.index + m[0].length));
    limits.push(amount - Number(strict));
  }
  return limits.length ? Math.min(...limits) : undefined;
}
export function parseMinutes(text: string) {
  const limits = Array.from(
    text.matchAll(
      /(?:(under|below|less than)\s+)?(\d+)\s*(?:mins?|minutes?)\b/g,
    ),
    (m) => Number(m[2]) - Number(!!m[1]),
  );
  if (limits.length) return Math.min(...limits);
}
export function changeSearch(t: string, previous: any) {
  if (!previous) return;
  const next = { ...previous };
  if (/^(?:set )?budget (?:to )?₹?\d+$/.test(t)) {
    next.max_price = Number(t.match(/\d+/)![0]);
    return next;
  }
  if (
    /^(show alternatives|another dish|try another dish|something else|kuch aur)$/.test(
      t,
    )
  ) {
    if (previous.meal) return;
    delete next.query;
  } else if (/^allow [1-9]\d* min(ute)?s?$/.test(t))
    next.max_eta_minutes = Number(t.split(" ")[1]);
  else if (/^(just (the )?mains?|only mains?)$/.test(t) && previous.meal)
    next.meal = "mains";
  else if (/^(make it|try|just) (one|two|three|four|[1-9]\d?)$/.test(t))
    next.quantity = parsePeople("for " + t.split(" ").at(-1));
  else if (/^try [a-z ]+ instead$/.test(t) && !previous.meal)
    next.query = t.slice(4, -8).trim();
  else return;
  return next;
}
