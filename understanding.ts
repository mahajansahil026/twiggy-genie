import { encode, semantic } from "./rank.js";
import { read } from "./dataset.js";

// Descriptors are search hints, never ingredient or allergen evidence.
// Validate the destination of every hint against the supplied catalogue.
const descriptions: Record<string, string[]> = {
  "masala dosa": [
    "crispy South Indian fermented crepe stuffed with spiced potato",
    "thin crunchy rice pancake with potato filling",
  ],
  "idli sambar": [
    "steamed soft rice cakes dipped in lentil stew",
    "fluffy South Indian steamed cakes with sambar",
  ],
  "medu vada": [
    "savoury fried lentil doughnuts",
    "crisp South Indian lentil fritters with a hole",
  ],
  "paneer butter masala": [
    "cottage cheese cubes in a creamy tomato curry",
    "Indian cottage cheese in rich buttery red gravy",
  ],
  "dal makhani": [
    "slow cooked creamy black lentils",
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
    "fried potato patty sandwich with chutney",
  ],
  "gulab jamun": [
    "round fried milk balls soaked in sugar syrup",
    "soft brown syrupy balls for dessert",
  ],
  rasmalai: [
    "soft cheese patties in sweet saffron milk",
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
    "chickpea curry with deep fried fluffy bread",
  ],
  "millet khichdi": [
    "comforting porridge of millet and lentils",
    "one pot millet lentil meal",
  ],
  "lemon rice": ["citrusy yellow rice", "tangy South Indian rice with lemon"],
};
const names = [
  ...new Set<string>(
    read("dishes").map((d) => d.name.split(" (")[0].toLowerCase()),
  ),
];
const anchors = Object.entries(descriptions)
  .filter(([name]) => names.includes(name))
  .flatMap(([name, phrases]) => phrases.map((phrase) => ({ name, phrase })));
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
export async function inferDish(t: string, emit: (event: any) => void) {
  if (!semantic) return;
  const start = Date.now();
  try {
    const vectors = await (cached ??= (async () => {
      const rows: number[][] = [];
      for (let i = 0; i < anchors.length; i += 8)
        rows.push(
          ...(await encode(anchors.slice(i, i + 8).map((x) => x.phrase))),
        );
      return rows;
    })());
    const [v] = await encode([t]);
    const scores = new Map<string, number>();
    vectors.forEach((vec, i) => {
      const name = anchors[i].name,
        score = vec.reduce((s, x, j) => s + x * v[j], 0);
      scores.set(name, Math.max(score, scores.get(name) ?? -1));
    });
    const [[name, score], [, runner]] = [...scores.entries()].sort(
      (a, b) => b[1] - a[1],
    );
    const accepted = score >= 0.54 && score - runner >= 0.06;
    emit({
      inference: "MiniLM dish",
      ok: true,
      ms: Date.now() - start,
      similarity: +score.toFixed(3),
      margin: +(score - runner).toFixed(3),
      suggestion: accepted ? name : null,
    });
    return accepted ? name : undefined;
  } catch {
    cached = undefined;
    emit({ inference: "MiniLM dish", ok: false, ms: Date.now() - start });
  }
}
