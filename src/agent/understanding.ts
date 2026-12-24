import { removeNegativeHints, normalizeExclusions } from "./restrictions.js";
import { classify } from "./focus.js";
import { encode, semantic } from "./rank.js";
import { read } from "../storage/dataset.js";

// Descriptors are search hints, never ingredient or allergen evidence.
// Validate the destination of every hint against the supplied catalogue.
export const descriptions: Record<string, string[]> = {
  "masala dosa": [
    "crispy South Indian fermented crepe stuffed with spiced potato",
    "thin crunchy rice pancake with potato filling",
  ],
  "idli sambar": [
    "steamed soft rice cakes dipped in lentil stew",
    "fluffy South Indian steamed cakes with sambar",
    "steamed white rice discs in a lentil soup",
  ],
  "medu vada": [
    "savoury fried lentil doughnuts",
    "crunchy fried lentil rings with coconut chutney",
    "crisp South Indian lentil fritters with a hole",
  ],
  "paneer butter masala": [
    "cottage cheese cubes in a creamy tomato curry",
    "Indian cottage cheese in rich buttery red gravy",
  ],
  "dal makhani": [
    "slow cooked creamy black lentils",
    "rich black lentils finished with butter and cream",
    "buttery black lentil curry",
  ],
  "aloo paratha": [
    "flatbread stuffed with seasoned potatoes",
    "potato filled Indian bread",
  ],
  "pani puri": [
    "hollow crispy shells with tangy spiced water",
    "street snack of crunchy shells with mint water",
  ],
  "bhel puri": [
    "tangy crunchy puffed rice street snack",
    "puffed rice mixed with chutneys",
  ],
  "pav bhaji": [
    "mashed vegetable curry with buttered bread rolls",
    "spiced mashed vegetables with toasted buns",
  ],
  "vada pav": [
    "Mumbai potato fritter in a bun",
    "spicy potato croquette served in a bun",
    "fried potato patty sandwich with chutney",
  ],
  "gulab jamun": [
    "round fried milk balls soaked in sugar syrup",
    "fried milk dumplings in cardamom sugar syrup",
    "soft brown syrupy balls for dessert",
  ],
  rasmalai: [
    "soft cheese patties in sweet saffron milk",
    "cheese dumplings in thickened milk",
    "soft dessert discs in chilled sweet milk",
  ],
  "chocolate brownie": [
    "dense fudgy chocolate cake square",
    "fudgy chocolate baked dessert",
  ],
  "fruit custard": [
    "chilled custard with mixed fruit",
    "chopped fruits in sweet creamy custard",
  ],
  "butter chicken": [
    "tender chicken in buttery tomato gravy",
    "creamy tomato chicken curry",
  ],
  "egg fried rice": [
    "wok tossed rice with scrambled eggs",
    "Chinese rice fried with egg",
  ],
  "veg hakka noodles": [
    "stir fried Chinese noodles with vegetables",
    "wok tossed veggie noodles",
  ],
  "chole bhature": [
    "spicy chickpeas with puffed fried bread",
    "Punjabi chickpeas served with fluffy fried bread",
    "chickpea curry with deep fried fluffy bread",
  ],
  "millet khichdi": [
    "comforting porridge of millet and lentils",
    "one pot millet lentil meal",
  ],
  "lemon rice": ["citrusy yellow rice", "tangy South Indian rice with lemon"],
};
// Complete the catalogue vocabulary. This text is authored separately
// from the menu and is never part of the eligibility check.
Object.assign(descriptions, {
  "mysore masala dosa": [
    "spicy South Indian crepe spread with red garlic chutney and potato",
  ],
  "chettinad chicken": [
    "Tamil style peppery chicken curry with roasted spices",
  ],
  "rava upma": ["savoury semolina breakfast with vegetables and mustard seeds"],
  "veg manchurian": [
    "Indo Chinese deep fried vegetable balls in soy garlic sauce",
  ],
  "kung pao chicken": [
    "Chinese diced chicken with crunchy peanuts and dried chilli",
  ],
  "chilli paneer": [
    "Indo Chinese spicy fried Indian cheese with peppers and soy sauce",
  ],
  "schezwan fried rice": [
    "fiery wok rice flavoured with red chilli garlic sauce",
  ],
  "paneer biryani": [
    "aromatic layered basmati with spiced paneer cubes",
    "dum rice cooked with Indian cottage cheese",
  ],
  "egg biryani": ["fragrant spiced rice and boiled eggs"],
  "veg dum biryani": ["slow steamed layers of basmati and mixed vegetables"],
  "mutton biryani": ["spiced goat meat slow cooked in fragrant basmati"],
  "hyderabadi chicken biryani": [
    "Hyderabad dum cooked basmati with marinated chicken layers",
  ],
  dabeli: ["Gujarati bread bun with sweet spicy potatoes and pomegranate"],
  "chicken kathi roll": [
    "street style toasted paratha wrap filled with chicken",
  ],
  "sprouts chaat": [
    "mung bean sprouts tossed with spices and onions",
    "fresh sprouted lentil salad with lime",
  ],
  "paneer tikka salad": ["grilled Indian cheese with leafy vegetables"],
  "grilled chicken bowl": [
    "protein bowl with flame grilled chicken and veggies",
  ],
  "quinoa salad": [
    "quinoa grain bowl with fresh vegetables",
    "chilled salad of quinoa and cucumber",
  ],
  "peanut chikki": ["crunchy groundnut brittle bound with jaggery"],
  "jeera rice": [
    "basmati rice seasoned with cumin",
    "rice pilaf with toasted jeera seeds",
  ],
  "rogan josh": ["aromatic red Kashmiri lamb curry"],
  "kadai paneer": [
    "Indian paneer cooked in a wok with capsicum and ground spices",
  ],
  "veg thali": ["assorted vegetarian platter with rice bread and curries"],
  "fish fry": ["crispy pan fried fish with masala"],
  "crab masala": ["coastal crab cooked in a spiced sauce"],
  "prawn curry": ["seafood gravy with shrimp and coconut"],
});
const names = [
  ...new Set<string>(
    read("dishes").map((d) => d.name.split(" (")[0].toLowerCase()),
  ),
];
const anchors = names.flatMap((name) =>
  [name, ...(descriptions[name] ?? [])].map((phrase) => ({ name, phrase })),
);
let cached: Promise<number[][]> | undefined;
function edits(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(
        Math.min(
          row[j] + 1,
          next[j - 1] + 1,
          row[j - 1] + Number(a[i - 1] !== b[j - 1]),
        ),
      );
    row = next;
  }
  return row[b.length];
}
const terms = [
  ...new Set([
    ...names,
    "dosa",
    "paneer",
    "biryani",
    "idli",
    "paratha",
    "noodles",
    "sambar",
    "khichdi",
    "rasmalai",
    "brownie",
    "manchurian",
    "sandwich",
    "pizza",
    "burger",
    "dessert",
  ]),
];
export function spelling(t: string) {
  const words = t
    .split(
      /\b(?:without|avoid|bina|allerg\w*|no|except|exclude|under|within|below|budget)\b/,
    )[0]
    .replace(/[^a-z ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const hits = new Map<string, number>();
  for (const phrase of terms) {
    const k = phrase.split(" ").length;
    for (let i = 0; i <= words.length - k; i++) {
      const fragment = words.slice(i, i + k).join(" ");
      if (
        fragment === phrase ||
        fragment.length < 4 ||
        Math.abs(fragment.length - phrase.length) > 2 ||
        fragment[0] !== phrase[0]
      )
        continue;
      const cost = edits(fragment, phrase);
      if (cost > (phrase.length >= 8 ? 2 : 1)) continue;
      const score = 1 - cost / phrase.length + (k - 1) * 0.09;
      hits.set(phrase, Math.max(score, hits.get(phrase) ?? 0));
    }
  }
  const list = [...hits.entries()].sort((a, b) => b[1] - a[1]);
  if (
    list[0] &&
    list[0][1] >= 0.75 &&
    (!list[1] || list[0][1] - list[1][1] > 0.025)
  )
    return list[0][0];
}
// Only normalize vocabulary in the text used for retrieval. Original requests
// remain the source of exclusions, totals and quantity checks.
const vocabulary: [RegExp, string][] = [
  [/\b(?:garbanzos?|kabuli chana|chana)\b/g, "chickpeas"],
  [/\b(?:black )?urad(?: dal)?\b/g, "black lentils"],
  [/\b(?:murmura|kurmura|muri)\b/g, "puffed rice"],
  [/\b(?:jal ?jeera|pani masala)\b/g, "spiced water"],
  [/\b(?:chenna|chhena)\b/g, "cheese"],
  [/\b(?:aloo|batata|spuds?)\b/g, "potato"],
  [/\bnimbu\b/g, "lemon"],
  [/\bmurgh\b/g, "chicken"],
  [/\bmatar\b/g, "peas"],
];
export function foodPhrase(text: string) {
  const phrase = normalizeExclusions(text)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(
      /^(?:i(?:'d| would) (?:love|like)|i(?: am|'m) (?:after|craving|looking for)|(?:can|could) i (?:have|get|see)|(?:show|find|give|bring|get)(?: me)?|please|order)\s+/,
      "",
    )
    .split(
      /\b(?:within|under|below|budget|without|avoid|bina|except|exclude|allerg\w*|no |at most|up to|less than|(?:for |in )?\d+(?:\.\d+)?\s*(?:se kam|ke andar|tak|rupees?|rs|inr|mins?|minutes?|hrs?|hours?|budget|max))\b|₹/,
    )[0]
    .replace(/(?:,? (?:but|and))?\s*$/, "")
    .trim();
  return vocabulary.reduce(
    (s, [rx, term]) => s.replace(rx, term),
    removeNegativeHints(phrase),
  );
}
export async function shortlist(text: string) {
  const vectors = await (cached ??= (async () => {
    const rows: number[][] = [];
    for (let i = 0; i < anchors.length; i += 8)
      rows.push(
        ...(await encode(anchors.slice(i, i + 8).map((x) => x.phrase))),
      );
    return rows;
  })().catch((error) => {
    cached = undefined;
    throw error;
  }));
  const [v] = await encode([foodPhrase(text)]);
  const scores = new Map<string, number>();
  vectors.forEach((vec, i) => {
    const name = anchors[i].name,
      score = vec.reduce((s, x, j) => s + x * v[j], 0);
    scores.set(name, Math.max(score, scores.get(name) ?? -1));
  });
  return [...scores.entries()]
    .map(([name, score]) => ({ name, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}
type Signal = { name: string; score: number };
// Thresholds are routing rules, never probability estimates. The decoder
// can break a close tie but never introduce a fifth dish or authorize an edit.
export function resolve(rows: Signal[], vote?: string) {
  const [first, second] = rows;
  const margin = first.score - second.score;
  const clear = first.score >= 0.54 && margin >= 0.06;
  const tied = rows.filter(
    (x) => x.score >= 0.39 && first.score - x.score <= 0.095,
  );
  // Near ties are too close for one decoder vote to hide a possibility.
  const supported =
    margin >= 0.035 ? tied.find((x) => x.name === vote) : undefined;
  const choices = clear
    ? [first.name]
    : first.score < 0.43
      ? []
      : supported && supported.score >= 0.48 && supported === first
        ? [first.name]
        : tied.length > 1
          ? [
              first.name,
              (supported && supported !== first ? supported : second).name,
            ]
          : first.score >= 0.48
            ? [first.name]
            : [];
  return {
    choices,
    level: clear
      ? "strong"
      : choices.length === 1
        ? "tentative"
        : choices.length === 2
          ? "ambiguous"
          : "uncertain",
    similarity: +first.score.toFixed(3),
    margin: +margin.toFixed(3),
  };
}
export async function inferDish(t: string, emit: (event: any) => void) {
  const start = Date.now();
  if (!semantic) return;
  try {
    const rows = await shortlist(t);
    const elapsed = Date.now() - start;
    const labels = rows.map((x) => x.name).sort();
    const vote = await classify(foodPhrase(t), labels, emit, descriptions);
    const decision = resolve(rows, vote);
    emit({
      inference: "MiniLM dish",
      ok: true,
      ms: elapsed,
      ...decision,
      suggestion: decision.choices[0] ?? null,
    });
    return decision;
  } catch {
    emit({ inference: "MiniLM dish", ok: false, ms: Date.now() - start });
  }
}
