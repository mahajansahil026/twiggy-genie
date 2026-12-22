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
export function parsePeople(t: string) {
  const m = t.match(
    /\b(?:for|serves?)\s+(one|two|three|four|five|six|\d+)\b(?!\s*(?:min|rupees|rs\b))|\b(ek|do|teen|chaar|\d+)\s+(?:log|people|plates?|persons?|portions?)\b/,
  );
  if (!m) return;
  const value = m[1] ?? m[2];
  const words: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    ek: 1,
    do: 2,
    teen: 3,
    chaar: 4,
  };
  return words[value] ?? Number(value);
}
export function parsePrice(t: string) {
  const clean = t.replace(/(\d),(?=\d{3}\b)/g, "$1");
  const m = clean.match(
    /(?:under|below|less than|budget(?: of| is)?|within|at most|up to|max(?:imum)?|tak)\s*(?:₹|rs\.?|inr)?\s*(\d+)\b(?!\s*min)|(?:₹|rs\.?|inr)\s*(\d+)|\b(\d+)\s*(?:ke andar|se kam|tak|rupees)/,
  );
  if (!m) return;
  const price = Number(m[1] || m[2] || m[3]);
  return (
    price -
    (/under|below|less than/.test(m[0]) || /\d+\s*se kam/.test(clean) ? 1 : 0)
  );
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
