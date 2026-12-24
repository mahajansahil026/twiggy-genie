// An exclusion is actionable only when the catalogue has the corresponding
// tag. Recognizing one allergy in a list does not validate its neighbours.
const aliases: [RegExp, string[]][] = [
  [
    /\b(?:tree[-_ ]nuts?|cashews?|almonds?|pistachios?|walnuts?|kaju|badam)\b/g,
    ["tree_nut"],
  ],
  [/\b(?:peanuts?|ground[ -]?nuts?|m[ou]o?ng(?:ph?|f)ali)\b/g, ["peanut"]],
  [/\bnuts?\b/g, ["peanut", "tree_nut"]],
  [/\b(?:milk|doodh|dudh|dairy|lactose)\b/g, ["dairy"]],
  [/\b(?:egg[s]?|anda)\b/g, ["egg"]],
  [/\b(?:shrimp|prawns?|crab|lobster|shellfish)\b/g, ["shellfish"]],
  [/\bgluten\b/g, ["gluten"]],
  [/\b(?:soy|soya|soybeans?)\b/g, ["soy"]],
];
// Match only supported catalogue aliases, irrespective of sentiment.
export function mentionedAllergens(text: string) {
  return [
    ...new Set(
      aliases.flatMap(([pattern, names]) => (text.match(pattern) ? names : [])),
    ),
  ];
}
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
export function normalizeExclusions(t: string) {
  // Keep the ingredient list intact so that an unknown neighbour still blocks checkout.
  t = t
    .replace(
      /\b(?:skip|omit|leave out|cut out|exclude|(?:don't|do not|never) (?:include|use|put in|add)|steer clear of|go without|keep out)(?: the| any)?\s+(?!dessert\b|checkout\b|approval\b|confirmation\b|review\b|this\b|that\b|it\b|a step\b)/g,
      "avoid ",
    )
    .replace(
      /\b(?:not allowed to|forbidden to|not supposed to) (?:have|eat|consume)\b/g,
      "avoid",
    )
    .replace(
      /\b(?:is|are) (?:strictly )?(?:forbidden|banned|a problem|out of the question)\b/g,
      "allergy",
    );
  return t
    .replace(/’/g, "'")
    .replace(
      /\bse (?:dikk?at|parhej|parhez|takleef|taklif)(?: hoti)? hai\b/g,
      "allergy",
    )
    .replace(
      /\b(?:is |are )?(?:a )?(?:no[- ]go|out of the question|forbidden|prohibited|unsafe|not allowed|not suitable)(?: for (?:me|us))?\b/g,
      "allergy",
    )
    .replace(/\b(?:with)?out (?:even )?(?:any )?traces? of\b/g, "without")
    .replace(
      /\b(?:i|we)(?:'m| am| are|'re) (?:not allowed|unable|not supposed) to (?:eat|have|consume|take)\b/g,
      "avoid",
    )
    .replace(/\b(?:is|are) (?:really )?bad for (?:me|us)\b/g, "allergy")
    .replace(
      /\b(?:no|avoid|without) (?:milk or dairy|dairy or milk)(?: products)?\b/g,
      "avoid dairy",
    )
    .replace(/\b(?:non[- ]dairy|lactose[- ]free)\b/g, "dairy free")
    .replace(
      /\b(?:make sure|ensure|check that|please check|please ensure)(?: that)? (?:it|this|the (?:dish|meal|food|order)) (?:doesn't|does not|shouldn't|should not|must not|can't|cannot) (?:have|contain|include|use)(?: any)?\b/g,
      "avoid",
    )
    .replace(
      /\b(?:(?:does|must|can|should) not|doesn't|mustn't|shouldn't|can't|cannot) (?:contain|include|use|be made with)(?: any)?\b/g,
      "avoid",
    )
    .replace(
      /\b(?:(?:i|we)(?:'m| am| are|'re)? (?:supposed to |need to |have to |must |should )?|(?:my |our )?(?:doctor|dietician|dietitian) (?:told|asked|advised) (?:me|us) to )?(?:cut (?:out|down on)|steer clear of|stay (?:well )?away from|keep away from|watch out for|eliminate|avoid consuming)(?: any| all)?\b/g,
      "avoid",
    )
    .replace(
      /\b(?:(?:can't|cannot|can not|unable to|don't|doesn't) (?:tolerate|handle|digest|do|consume|eat|have)|(?:sensitive|allergic|intolerant) to|sensitivity to|bad reaction to|adverse reaction to|react badly to)(?: any)?\b/g,
      "avoid",
    )
    .replace(
      /\b(?:doesn't|does not|doesnt|doesn’t|won't|will not) (?:suit|agree with|work for) (?:me|us|my friend)\b/g,
      "allergy",
    )
    .replace(
      /\b(?:bilkul |jaraa? bhi |zara bhi )?nahi(?: hona chahiye| chahiye| dalna| daalna| rakhna)?\b/g,
      "nahi",
    )
    .replace(/\b(?:doodh|dudh|दूध)\b/g, "milk")
    .replace(/\b(?:mat (?:dalo|daalo|dalna|daalna|rakhna))\b/g, "nahi")
    .replace(
      /\b(?:keep|leave) (?:the |any )?([a-z -]{2,35}?) (?:out of|off|away from) (?:my|the|our) (?:order|dish|food|plate|meal|cart)\b/g,
      "avoid $1",
    )
    .replace(
      /\b(?:i|we) (?:get (?:really )?sick (?:from|after eating)|react (?:badly )?to|(?:cannot|can't|can’t|can not|don't|do not) (?:tolerate|handle|digest|eat|have|consume|take)|need to avoid|have to avoid|must avoid|stay away from)(?: any)?\s+/g,
      "avoid ",
    )
    .replace(
      /\b(?:makes? (?:me|us) (?:sick|ill|unwell)|(?:doesn't|does not|doesn’t|doesnt) agree with (?:me|us)|(?:is |are )?off[- ]limits(?: for (?:me|us))?|(?:gives? (?:me|us) (?:hives|a reaction)))\b/g,
      "allergy",
    )
    .replace(
      /\b(?:strictly |absolutely )?no (?:trace of |traces of |amount of |any )/g,
      "no ",
    )
    .replace(
      /\b(?:allergic to|allergy to|avoid|without) (?:any |all |even a little )/g,
      "avoid ",
    );
}
export function exclusions(text: string) {
  text = normalizeExclusions(text);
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
