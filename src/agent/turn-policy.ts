import { parsePeople } from "./recovery.js";

// Accept only a complete chain of corrections to a single count. Don't
// drop free-form conditions, item names or trailing consent.
export function finalCount(text: string) {
  const suffix =
    text.match(
      /\s+(?:under|below|within|at most|without|avoid|up to)\s+.+$/,
    )?.[0] ?? "";
  if (suffix) text = text.slice(0, -suffix.length);
  const parts = text
    .split(
      /\s*[,;.]\s*|\s+(?=(?:actually|no wait|sorry|wait|i meant|on second thought)\b)/,
    )
    .filter(Boolean);
  if (
    parts.length < 2 ||
    !/^(?:make (?:it|that)|change (?:it|that) to|set (?:it|that) to) /.test(
      text,
    )
  )
    return;
  let final: string | undefined;
  let amended = false;
  for (const p of parts) {
    const correction =
      /^(?:actually|no wait|no|sorry|wait|i meant|on second thought|instead|rather)\b/.test(
        p,
      );
    amended ||= correction;
    const body = p.replace(
      /^(?:actually|no wait|no|sorry|wait|i meant|on second thought|instead|rather)\b\s*/,
      "",
    );
    if (!body && correction) continue;
    const hit = body.match(
      /^(?:(?:make (?:it|that)|change (?:it|that) to|set (?:it|that) to) )?(?:just |only )?(one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: plates?| portions?)?(?: instead)?(?: please)?$/,
    );
    if (!hit || (final && !amended)) return;
    final = hit[1];
  }
  if (
    amended &&
    final &&
    /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: portions?| plates?)?(?: instead)?(?: please)?$/.test(
      text,
    )
  )
    return "make it " + final + suffix;
}

// No normalization here produces consent. These rewrites can only
// request a price check, a proposed replacement or a quantity change.
export function correction(t: string) {
  const amended = finalCount(t.replace(/^(?:actually|sorry|wait)[, ]+/, ""));
  if (amended) return { edit: amended };
  const sentence = t
    .replace(
      /^(make (?:it|that) (?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)) and (no|without|under|within|avoid) /,
      "$1 $2 ",
    )
    .replace(
      /^(?:(?:actually|no|on second thought|sorry|scratch that|wait|hang on|please|rather)[,.!:]? |(?:can|could|would) you (?:please )?)+/,
      "",
    );
  const target = sentence.match(
    /^(?:(?:make|change|switch|replace) (?:it|that|this) (?:with |to |for )?|(?:i meant|switch to|change to|swap to|go with|let's do|let's have) )(.+?)$/,
  )?.[1];
  const short = sentence.match(/^(.+) instead$/)?.[1];
  const candidate = (target ?? short)
    ?.replace(/(?:,? please| instead)+$/, "")
    .trim();
  if (
    !candidate ||
    /^(?:it|that|this|the) (?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)$/.test(
      candidate,
    )
  )
    return;
  if (/^(?:a )?(?:pair|couple)$/.test(candidate))
    return { edit: "make it two" };
  if (
    /^(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: portions?| plates?)?(?: if (?:the )?(?:total|price|bill) stays)?(?:,? (?:under|below|within|at most|without|avoid|no |up to).*)?$/.test(
      candidate,
    )
  ) {
    const n = parsePeople("for " + candidate.split(" ")[0]);
    if (n !== undefined)
      return {
        edit:
          "make it " +
          n +
          candidate
            .slice(candidate.split(" ")[0].length)
            .replace(/^ (?:plates?|portions?)/, "")
            .replace(/^ if (?:the )?(?:total|price|bill) stays/, ""),
      };
  }
  if (!target && !/^(?:actually|no|on second thought|i meant|wait)\b/.test(t))
    return;
  return { target: candidate };
}

// Only hard bounds carry over from a failed search. Never copy the old
// dish, restaurant, requested count, guesses or sort into a fresh request.
export function carryLimits(args: any, previous: any) {
  for (const key of ["max_price", "max_eta_minutes"]) {
    // A new explicit bound may replace an unsuccessful search bound.
    // The profile and any saved cart constraint still apply in commerce.
    if (previous[key] != null && args[key] == null) args[key] = previous[key];
  }
  if (previous.allergens?.length)
    args.allergens = [
      ...new Set([...previous.allergens, ...(args.allergens ?? [])]),
    ];
  if (previous.diet)
    args.diet = ["jain", "veg", "eggetarian", "nonveg"].find(
      (d) => d === args.diet || d === previous.diet,
    );
}

type ToolCall = (name: string, args?: any) => Promise<any>;
// Only persist narrowings of a current order. Never write group, alternative
// or speculative meal budgets on behalf of a browsing customer.
export async function retain(call: ToolCall, current: any, args: any) {
  if (current.lines.length || current.next || current.sharing || current.hold)
    return current;
  const saved = current.limits;
  const allergens = (args.allergens ?? []).filter(
    (k: string) => !saved.excludes.includes(k),
  );
  const max_price =
    args.max_price > 0 && args.max_price < saved.cap
      ? args.max_price
      : undefined;
  const max_eta_minutes =
    args.max_eta_minutes > 0 &&
    args.max_eta_minutes < (saved.minutes ?? Infinity)
      ? args.max_eta_minutes
      : undefined;
  const diet = ["jain", "veg", "eggetarian", "nonveg"].indexOf(args.diet);
  const stricter =
    diet >= 0 &&
    diet < ["jain", "veg", "eggetarian", "nonveg"].indexOf(saved.diet);
  if (!max_price && !max_eta_minutes && !allergens.length && !stricter)
    return current;
  return call("add_to_cart", {
    operation: "restrict",
    expected_version: current.version,
    max_price,
    max_eta_minutes,
    allergens,
    diet: stricter ? args.diet : undefined,
  });
}
