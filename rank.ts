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
async function encode(texts: string[]) {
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
