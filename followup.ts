import { exclusions, normalizeExclusions } from "./restrictions.js";
import { normalizeBudget, parseMinutes, parsePrice } from "./recovery.js";

// Only explicit changes to an order. A comparison like “show milder options
// without dairy” is a search and must not mutate an existing basket.
export function changeLimits(t: string) {
  // Quantity + limits are handled together by the versioned line edit.
  if (
    /^make it (?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?:,? (?:under|below|within|without|avoid|no|up to|at most) .+)?$/.test(
      t,
    )
  )
    return;
  const text = normalizeBudget(normalizeExclusions(t))
    .replace(
      /^(?:(?:yes|no),? (?:but |only if )|(?:hang on|hold up|ek minute|one more thing|oh|hey|oops|fyi|btw|important|just a heads up|quick note|just remembered|i forgot|wait|hold on|by the way|(?:i )?(?:just remembered|forgot to mention)|actually|also|please|and|only(?: if)?|keep it|remember(?: that)?|make it)[,!:.-]? )+/,
      "",
    )
    .replace(
      /^(?:my |the )?(?:new )?budget (?:is )?(?:now |only )?/,
      "budget ",
    );
  const personal =
    /\b(?:allerg\w*|intoleran\w*|(?:i|we) (?:cannot|can’t|can't|need to avoid|must avoid|have to avoid))\b/.test(
      t,
    ) ||
    /^(?:no |avoid |exclude |leave out )/.test(text) ||
    (/\b(?:avoid|allergy)\b/.test(text) &&
      /\b(?:doctor|friend|cut out|must not|tolerate|stay away|sensitive|allergy|contain|suit me)\b/.test(
        t,
      ));
  // Requests can name a class of food without naming a catalogue dish.
  // Don't turn those searches into a request to change the active order.
  if (
    /\b(?:find|show|order me|looking for|craving|would like|want|food|options?|dishes|meals?|snacks?|breakfast|lunch|dinner|something|anything|kuch)\b/.test(
      text,
    ) &&
    !personal
  )
    return;
  if (
    /^(?:less spicy|kam teekha|milder|swap|replace|change|switch|option|choose|pick|add|try|meal|plan)\b/.test(
      text,
    ) &&
    !personal
  )
    return;
  const direct =
    /^(?:i(?: am|'m| have| cannot| can’t| can't| do not| don't)|we(?: are| have|'re)|allerg\w*|intolerant|no|without|avoid|exclude|bina|leave out|only|vegan|veg|vegetarian|eggetarian|jain|coeliac|celiac|lactose)\b/.test(
      text,
    ) ||
    /^(?:[a-z -]+)(?:[- ]free| allergy| allergies| intoleran(?:ce|t)| nahi)\b/.test(
      text,
    );
  const numeric =
    /^(?:₹|under |below |at most |within |up to |budget |less than |no more than |max(?:imum)? |cap (?:it )?at |\d+ (?:minutes?|mins?|rupees|rs|tak|se kam))/.test(
      text,
    );
  const { tags, unknown } = exclusions(text);
  // Recognise disclosures anywhere in the turn, including unanticipated
  // conversational prefixes. Do not turn a proposed edit into an update.
  const warning =
    /\b(?:allerg\w*|intoleran\w*|no |avoid |without |free|bina |nahi|exclude |leave out )/.test(
      text,
    );
  if (!direct && !numeric && !warning) return;
  if (
    !direct &&
    !numeric &&
    /^(?:make it |swap |replace |change |switch |option |choose |pick |add |try |get me |order |meal )/.test(
      text,
    ) &&
    !personal
  )
    return;
  const diet = /\bjain\b/.test(text)
    ? "jain"
    : /\beggetarian\b/.test(text)
      ? "eggetarian"
      : /\b(?:vegetarian|veg|no meat|meat[- ]free)\b/.test(text) &&
          !/\bnon[- ]?veg/.test(text)
        ? "veg"
        : undefined;
  const unsupported = unknown || /\bvegan\b/.test(text);
  const max_price = parsePrice(text),
    max_eta_minutes = parseMinutes(text);
  if (
    !unsupported &&
    !tags.length &&
    !diet &&
    max_price == null &&
    max_eta_minutes == null
  )
    return;
  return {
    allergens: tags,
    diet,
    max_price,
    max_eta_minutes,
    unverified_exclusion: unsupported,
  };
}

export function changeLine(t: string) {
  if (/^make (?:it|that) /.test(t)) return;
  const remove = t.match(
    /^(?:remove|delete|take out) (?:the |my )?(.+?)(?: from (?:my |the )?cart)?(?: please)?$/,
  );
  const set = t.match(
    /^(?:make|change|set) (?:the |my )?(.+?) (?:quantity )?(?:to )?(one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: please)?$/,
  );
  if (remove) return { name: remove[1], quantity: "0" };
  if (set && !/^(?:it|that|budget|limit)$/.test(set[1]))
    return { name: set[1], quantity: set[2] };
}

export function findLine(lines: any[], target: string) {
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\d]+/gu, " ")
      .trim()
      .replace(/\b(dosa|idli|biryani|roll|salad|paratha)s\b/g, "$1");
  const needle = normalize(target);
  if (!needle) return;
  if (/^(?:it|that|this|that one|this one|my item)$/.test(needle))
    return lines.length === 1 ? lines[0] : undefined;
  const matches = lines.filter(
    (d) =>
      (" " + normalize(d.name) + " ").includes(" " + needle + " ") ||
      d.id.toLowerCase() === needle,
  );
  if (matches.length === 1) return matches[0];
}
