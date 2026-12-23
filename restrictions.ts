// An exclusion is actionable only when the catalogue has the corresponding
// tag. Recognizing one allergy in a list does not validate its neighbours.
const aliases: [RegExp, string[]][] = [
  [
    /\b(?:tree[-_ ]nuts?|cashews?|almonds?|pistachios?|walnuts?|kaju|badam)\b/g,
    ["tree_nut"],
  ],
  [/\b(?:peanuts?|ground[ -]?nuts?|m[ou]o?ng(?:ph?|f)ali)\b/g, ["peanut"]],
  [/\bnuts?\b/g, ["peanut", "tree_nut"]],
  [/\b(?:milk|doodh|dairy|lactose)\b/g, ["dairy"]],
  [/\b(?:egg[s]?|anda)\b/g, ["egg"]],
  [/\b(?:shrimp|prawns?|crab|lobster|shellfish)\b/g, ["shellfish"]],
  [/\bgluten\b/g, ["gluten"]],
  [/\b(?:soy|soya|soybeans?)\b/g, ["soy"]],
];
// Remove recognised exclusions only from the retrieval hint. Exclusions
// and cart eligibility are always derived from the original request.
export function removeNegativeHints(text: string) {
  if (!/\b(?:nahi|mat|free|allerg\w*)\b/.test(text)) return text;
  for (const [pattern] of aliases) {
    text = text.replace(pattern, (match, offset) =>
      /^[\s-]*(?:nahi|mat|free|allerg\w*)\b/.test(
        text.slice(offset + match.length),
      )
        ? " "
        : match,
    );
  }
  return text
    .replace(/\b(?:nahi|mat|free)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function exclusions(text: string) {
  const tags = new Set<string>();
  if (/\b(?:coeliac|celiac)\b/.test(text)) tags.add("gluten");
  if (/\blactose[- ]intoleran(?:ce|t)\b/.test(text)) tags.add("dairy");
  let rest = text
    .replaceAll("#", " ")
    .replace(
      /\b(?:(?:cannot|can’t|can't|can not|don't|do not) (?:eat|have|consume|include|use|add|put(?: in)?)|intolerant to|leave out|free of|free from)\b/g,
      "avoid",
    )
    .replace(/\bintolerance (?:to|of)\b/g, "avoid")
    .replace(/\bintoleran(?:t|ce)\b/g, "allergy")
    .replace(/\b(?:severe(?:ly)?|highly|very) (allerg\w*)/g, "$1")
    .replace(/\bse allergy(?: hai)?\b/g, "allergy")
    .replace(/\bno more than\b/g, "at most")
    .replace(
      /\b(?:meat[- ]free|no meat|no non[- ]?veg|no spice|no dessert|without dessert|bilkul teekha nahi)\b/g,
      " ",
    )
    .replace(/\beggless\b/g, "egg free")
    .replace(/\b(peanut|gluten|soy|dairy|egg)free\b/g, "$1 free");
  if (
    /\b(?:no|without|free|allerg\w*|nahi|avoid|exclude|except|bina|mat|nuts?)\b/.test(
      rest,
    )
  ) {
    // Replace only known terms. An unknown word can never become a tag.
    for (const [pattern, names] of aliases) {
      rest = rest.replace(pattern, () => {
        for (const name of names) tags.add(name);
        return "#";
      });
    }
    rest = rest
      .replace(/#+(?:[- ]free)?/g, "#")
      .replace(
        /\b(?:no|without|avoid|exclude|except|bina|allergic to|allergy to|allergies to|allergens?)\s*[:=]?\s*(?:any |all )?(?=#)/g,
        "",
      )
      .replace(/#\s+(?:allerg(?:y|ies)|nahi|mat)\b/g, "#")
      .replace(
        /#\s*(?:(?:,|\/|&|\band\b|\bor\b|\baur\b|\bplus\b|\bas well as\b)\s*)+(?=i\b|i'm\b|under\b|within\b|below\b|at most\b|up to\b|veg\b|vegetarian\b|jain\b|spicy\b|mild\b|please\b|₹|\d)/g,
        "# ",
      );
    if (
      /\b(?:no|without|free|allerg\w*|nahi|avoid|exclude|except|bina|mat)\b/.test(
        rest,
      ) ||
      /#\s*(?:(?:,|\/|&|\band\b|\bor\b|\baur\b|\bplus\b|\bas well as\b)\s*)+[a-z]/.test(
        rest,
      ) ||
      /\b(?:sesame|mustard|fish|celery|lupin|onions?|garlic|sunflower|kiwi|strawberr(?:y|ies)|coconut|wheat)\b/.test(
        text,
      )
    )
      return { unknown: true, tags: [] };
  }
  return { unknown: false, tags: [...tags] };
}
