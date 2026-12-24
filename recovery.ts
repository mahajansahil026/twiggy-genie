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
  // Keep numbers that qualify a price, a time or a rating out of portions.
  const shared =
    /\b(?:for (?:both of us|(?:me|myself) and (?:my |a |one )?(?:friend|partner|wife|husband|brother|sister|colleague|roommate))|for (?:a )?couple)\b/.test(
      t,
    );
  t = t
    .replace(/^mangwa (?=(?:ek|do|teen|chaar|one|two|three|four|[0-9]+) )/, "")
    .replace(
      /^(?:hey[, ]+)?(?:please )?(?:(?:can|could|would|will) (?:you|i|we)(?: please)? (?:get(?: me| us)?|bring(?: me| us)?|order|have|send(?: me| us)?|find(?: me| us)?|show(?: me| us)?)|i(?:'d| would) (?:like|love)|we(?:'d| would) (?:like|love)|i(?:'m| am) craving|(?:bring|send|give)(?: me| us)?|get us)\s+/,
      "",
    )
    .replace(/\b(?:a |one )?(?:pair|couple) of\b/g, "two")
    .replace(/\bhalf a dozen\b/g, "6")
    .replace(/\b(?:a |one )dozen\b/g, "12");
  if (
    /^(?:(?:please )?(?:order|get me|add|i want|i would like|can i get|find|show me|bring me) )?-?(?:\d*\.\d+|\d+\/\d+)\s+(?!min|hrs?|hours?|rupees|rs\b|inr\b)[a-z]|\b\d+[./]\d+\s+(?:log|people|plates?|persons?|portions?)\b/.test(
      t,
    )
  )
    return 0;
  const people = t.match(
    /\b(?:for|serves?)\s+(zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b(?![./]\d|\s*(?:min|rupees|rs\b|inr\b|hours?|hrs?|[mh]\b|budget))|\b(ek|do|teen|chaar|zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:log|people|plates?|persons?|portions?)\b/,
  );
  const order = t.match(
    /^(?:(?:please\s+)?(?:order|get me|add|i want|i would like|can i get|find|show me|bring me)\s+)?(zero|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|chaar|-?\d+)\s+(?!min|hrs?|hours?|ke andar|se kam|tak|rupees|rs\b|inr\b|you\b|i\b|not\b|we\b)[a-z]/,
  );
  const count = (v: string) => (v === "zero" ? 0 : (units[v] ?? Number(v)));
  const size = people ? count(people[1] ?? people[2]) : shared ? 2 : undefined;
  if (shared && size !== 2) return 0;
  if (!order) return size ?? undefined;
  const portions = count(order[1]);
  // A conflicting group size requires clarification before staging anything.
  return size != null && size !== portions ? 0 : portions;
}
// Canonicalize explicit spending expressions. Numeric parsing below
// still intersects *all* bounds and distinguishes strict from inclusive.
export function reserveCap(t: string) {
  // Match complete reserve instructions before scanning for simple bounds.
  // Do not treat the amount to reserve as another cap.
  const money = "(?:₹|rs\\.? |inr )?([0-9]{1,7})(?: rupees?)?";
  const reserve = t.replace(/\ba hundred\b/g, "100");
  const first = reserve.match(
    new RegExp(
      "^(?:keep|set|put|save) " +
        money +
        " aside (?:from|out of) (?:my |our )?" +
        money +
        "(?: budget)?$",
    ),
  );
  const last = reserve.match(
    new RegExp(
      "^(?:i have|we have|my budget is) " +
        money +
        ",? (?:but |and )?(?:save|reserve|keep) " +
        money +
        "(?: aside| for later)?$",
    ),
  );
  return first
    ? Number(first[2]) - Number(first[1])
    : last
      ? Number(last[1]) - Number(last[2])
      : undefined;
}
export function normalizeBudget(t: string) {
  const reserve = reserveCap(t);
  if (reserve != null) return "budget " + reserve;
  t = t
    .replace(
      /\b(?:rupaye|rupay|rupeye|rs)\b(?= (?:hain?|bache|hi|left))/g,
      "rupees",
    )
    .replace(
      /\b(?:my wallet (?:only )?(?:has|contains)|(?:we|i)(?:'ve)? (?:can (?:only |just )?(?:spare|spend|pay|afford)|(?:only |just )?(?:have|got) (?:just|only))|(?:don't|do not|never) let (?:the |my )?(?:bill|price|total) (?:cross|exceed)|(?:mere|hamare) paa?ss?(?: bas| sirf| only)?|(?:mera )?budget (?:bas|sirf))\s+(?=(?:₹|rs\.? |inr )?\d+(?!\d)(?! (?:minutes?|mins?|people|portions?|items?|hours?)\b))/g,
      "budget ",
    )
    .replace(
      /^(?:bas|sirf|just|only) (?=\d+ (?:rupees?|max|tak|bache|hi\b))/,
      "budget ",
    );
  return (
    t
      .replace(/’/g, "'")
      // A stated hard stop is inclusive. Preserve stricter comparisons
      // already attached to the amount and leave durations alone.
      .replace(
        /\b(\d+(?:\.\d+)?)(?: rupees?)? is (?:my |our |the )?(?:absolute )?hard (?:stop|limit|ceiling|cap)\b/g,
        "$1 rupees",
      )
      .replace(
        /\b(?:my (?:total )?spending power|the most (?:i|we) have|my (?:total )?allowance|my wallet limit)(?: is| of)?\s+(?=₹|\d|inr|rs)/g,
        "budget ",
      )
      .replace(
        /\b(\d+)\s*[,.-]?\s+that(?:'s| is) all (?:i|we) can (?:afford|pay|spend)\b/g,
        "$1 rupees",
      )
      .replace(
        /\b(under|below|less than)\s+((?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?)\s*(?:rupees |rs )?(?:including|with) (?:everything|all fees|delivery)\b/g,
        "$1 $2",
      )
      .replace(
        /\b(?:(?:i|we) )?(?:can't|cannot|can not|won't|will not|don't|do not|mustn't|must not) (?:afford|spend|pay|go)(?: (?:to pay|to spend|anything))? (?:any )?(?:more than|over|above|past)\b/g,
        "budget",
      )
      .replace(
        /\b(?:no more than|stay within|keep (?:the |my |our )?(?:final |total )?(?:bill|cost|spend|total|amount|expense|order|price) (?:within|to|at)|(?:the )?(?:total|bill|cost) (?:must|should|can) (?:be |stay )?(?:at most|within)|i(?:'m| am) capped at)\s+(?=(?:₹|rs\.?|inr)?\s*\d)/g,
        "budget ",
      )
      .replace(
        /\b(?:rs\.? |inr )?(\d+(?:\.\d+)?)\s*(?:rupees |rs )?(?:is (?:absolutely )?all (?:i|we) (?:can (?:afford|pay|spend)|have|have got)|(?:including|with) (?:everything|all fees|delivery)|se (?:ek paisa bhi )?(?:zyada|jyada|upar) (?:nahi|mat))\b/g,
        (_, amount) => amount + " rupees",
      )
      .replace(
        /\b(?:my |our |the )?(?:(?:new|absolute|hard|strict|total|overall|maximum|max|spending|spend|purchase|price|money|cost|order|bill|budget|payment)\s+)*(?:cap|ceiling|limit|hard stop)(?: (?:for (?:the )?(?:whole )?order|for everything|in total))?\s*(?:(?:is|of|at|to|would be|should be)\s+)?(?=[:=₹\d]|(?:rs\.?|inr)\s*\d)/g,
        "budget ",
      )
      .replace(
        /\b(?:(?:the )?most (?:i|we) (?:can|will|could|want to|would) (?:pay|spend|afford)(?: is)?|(?:i|we)(?:'ve)? (?:only )?(?:have|got)(?: only)?|(?:i|we) can (?:spend|pay|afford)(?: up to| at most)?|(?:keep|bring) (?:it|(?:the )?(?:bill|total|price|cost|whole thing)) (?:to|at)|(?:do not|don't|never|cannot|can't) (?:spend|go|pay|cost|charge)(?: me)?(?: a rupee| even a rupee| a penny| anything)? (?:over|above|past)|(?:nothing|no more) (?:above|over)|not (?:a rupee|a penny) (?:above|over))\s+(?=(?:₹|rs\.?|inr)?\s*\d+(?![\d.])(?!(?:\s*(?:min|hours?|hrs?|people|plates?|portions?|friends?|guests?|items?)\b)))/g,
        "budget ",
      )
      .replace(
        /\b(\d+(?:\.\d+)?)\s*(?:bucks|rupe[e]?s?|rs\.?|inr)(?=\s|$|[,.])/g,
        "$1 rupees",
      )
      // Delete a trailing qualifier only when a comparison already binds
      // the amount. Rewriting "under 272 in total" as "under budget 272"
      // would lose the strict inequality.
      .replace(
        /\b(under|below|less than|at most|up to|within|budget|maximum|max)\s+((?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?)\s+(?:in total|altogether|all in|tops|to spend)\b/g,
        "$1 $2",
      )
      .replace(
        /\b(\d+)\s+(?:to spend|all in|altogether|in total|tops|is (?:my|our|the) (?:limit|budget|maximum|cap))\b/g,
        (_, amount) => amount + " rupees",
      )
  );
}
export function parsePrice(t: string) {
  const clean = normalizeBudget(t).replace(
    /(\d),(?=(?:\d{2},)*\d{3}\b)/g,
    "$1",
  );
  const limits: number[] = [];
  // Catalog prices are whole rupees. Round each inclusive or exclusive limit
  // before taking the minimum, keeping delivery times out of the price parser.
  for (const m of clean.matchAll(
    /(?:\b(?:under|below|less than|budget(?: of| is)?|within|at most|up to|(?:no|not|(?:do not|don't|must not) spend) more than|not over|(?:do not|don't|must not) exceed|cap(?: it)? at|max(?:imum)?(?: total| price)?|tak)\s*[:=]?\s*(?:₹|rs\.?|inr)?|₹|\brs\.?|\binr)\s*(-?\d+(?:\.\d+)?)\b(?!\s*(?:min|hours?|hrs?|[mh]\b)|\.\d)|\b(\d+(?:\.\d+)?)\s*(?:ke andar|se kam|tak|rupees|rs|inr|budget|max(?:imum)?)\b/gi,
  )) {
    const amount = Number(m[1] || m[2]);
    const strict =
      /under|below|less than|se kam/i.test(m[0]) ||
      /^\s*se kam\b/i.test(clean.slice(m.index + m[0].length));
    limits.push(strict ? Math.ceil(amount) - 1 : Math.floor(amount));
  }
  return limits.length ? Math.min(...limits) : undefined;
}
export function parseMinutes(text: string) {
  const limits = Array.from(
    text.matchAll(
      /(?:(under|below|less than)\s+)?(\d+(?:\.\d+)?)\s*(mins?|minutes?|m|hours?|hrs?|h)\b(?:\s+(se kam)\b)?/g,
    ),
    (m) => {
      const minutes = Number(m[2]) * (m[3].startsWith("h") ? 60 : 1);
      return m[1] || m[4] ? Math.ceil(minutes) - 1 : Math.floor(minutes);
    },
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
  else return;
  return next;
}
