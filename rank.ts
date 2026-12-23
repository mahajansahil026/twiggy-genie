import { existsSync } from "node:fs";
export const semantic = existsSync(
  "data/models/Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx",
);
async function loadEncoder() {
  const { pipeline, env } = await import("@huggingface/transformers");
  env.localModelPath = "data/models/";
  env.allowRemoteModels = false;
  return pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
    dtype: "q8",
    session_options: {
      intraOpNumThreads: 1,
      enableCpuMemArena: false,
      enableMemPattern: false,
    },
  });
}
let loading: ReturnType<typeof loadEncoder> | undefined;
export async function encode(texts: string[]) {
  const engine = await (loading ??= loadEncoder());
  return (await engine(texts, { pooling: "mean", normalize: true })).tolist();
}
const vectors = new Map<string, number[]>();
const label = (x: any) =>
  x.name.split(" (")[0] +
  " • " +
  x.cuisine +
  " • " +
  (x.spice_level >= 4 ? "spicy" : "mild");
export async function rank(text: string, choices: any[]) {
  if (!semantic || !text || !choices.length) return;
  const missing = [...new Set(choices.map(label))].filter(
    (x) => !vectors.has(x),
  );
  for (let i = 0; i < missing.length; i += 24) {
    const batch = missing.slice(i, i + 24);
    const result = await encode(batch);
    batch.forEach((x, j) => vectors.set(x, result[j]));
  }
  const [v] = await encode([text]);
  for (const x of choices)
    x.similarity = Number(
      vectors
        .get(label(x))!
        .reduce((a, y, i) => a + y * v[i], 0)
        .toFixed(3),
    );
  const score = (x: any) => x.similarity + 0.11 * x.rating - 0.006 * x.eta;
  choices.sort((a, b) => score(b) - score(a));
}

// Similarity can only choose an ordering of eligible results. There is no
// embedding-based path to modifying restrictions, editing a cart or consent.
const examples = {
  cheapest: [
    "Which one costs the least?",
    "I want to save money on this meal",
    "Which one is easy on my wallet?",
  ],
  fastest: [
    "What will be delivered the soonest?",
    "I'm in a hurry and can't wait long",
    "Which one reaches my door first?",
  ],
  rating: [
    "Which dish do customers rate most highly?",
    "I prefer great reviews",
    "Which is the crowd favourite?",
  ],
};
const labels = Object.keys(examples);
let examplesCache: Promise<number[][]> | undefined;
export async function suggestedSort(t: string, emit: (event: any) => void) {
  if (!semantic) return;
  const start = Date.now();
  try {
    const anchors = await (examplesCache ??= encode(
      Object.values(examples).flat(),
    ));
    const [query] = await encode([t]);
    const scores = labels
      .map((name, i) => ({
        name,
        score: Math.max(
          ...anchors
            .slice(3 * i, 3 * i + 3)
            .map((vec) => vec.reduce((sum, x, j) => sum + x * query[j], 0)),
        ),
      }))
      .sort((x, y) => y.score - x.score);
    const winner = scores[0];
    const sort =
      winner.score >= 0.47 && winner.score - scores[1].score >= 0.06
        ? winner.name
        : undefined;
    emit({
      inference: "MiniLM preference",
      ok: true,
      ms: Date.now() - start,
      sort: sort ?? null,
      similarity: +winner.score.toFixed(3),
    });
    return sort;
  } catch {
    examplesCache = undefined;
    emit({ inference: "MiniLM preference", ok: false, ms: Date.now() - start });
  }
}
