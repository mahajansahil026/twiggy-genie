import { existsSync } from "node:fs";

const id =
  process.env.LOCAL_FOCUS === "base"
    ? "Xenova/flan-t5-base"
    : "Xenova/flan-t5-small";
export const generative =
  process.env.LOCAL_FOCUS !== "off" &&
  existsSync("data/models/" + id + "/onnx/decoder_model_merged_quantized.onnx");
async function loadGenerator() {
  const { pipeline, env } = await import("@huggingface/transformers");
  env.localModelPath = "data/models/";
  env.allowRemoteModels = false;
  return pipeline("text2text-generation", id, {
    dtype: "q8",
    session_options: {
      intraOpNumThreads: 1,
      enableCpuMemArena: false,
      enableMemPattern: false,
    },
  });
}
let engine: ReturnType<typeof loadGenerator> | undefined;
import { decoderPool } from "./inference-pool.js";
let retryAt = 0;
async function generator() {
  if (Date.now() < retryAt) throw Error("MODEL_COOLDOWN");
  if (process.env.TEST_DB && process.env.SIMULATE_MODEL_FAILURE)
    throw Error("Simulated outage");
  return (engine ??= loadGenerator().catch((e) => {
    engine = undefined;
    retryAt = Date.now() + 5000;
    throw e;
  }));
}
// Only return an index into a server-owned shortlist. Never use generated
// text as an argument, shopping constraint, tool name, or approval.
export async function classify(
  text: string,
  labels: string[],
  emit: (event: any) => void,
  descriptions: Record<string, string[]> = {},
  intent = false,
) {
  if (!generative || !labels.length) return;
  const start = Date.now();
  const letters = "ABCD";
  const context = labels
    .slice(0, 4)
    .map(
      (name, i) =>
        "(" +
        letters[i] +
        ") " +
        name +
        " - " +
        (descriptions[name]?.[0] ?? name),
    )
    .join(" ");
  const prompt = intent
    ? "Does the customer want to order food, or ask a question about food or delivery? Customer: " +
      text.slice(0, 400) +
      " Options: (A) order (B) query. Answer with the letter."
    : "Which Indian dish matches this description? " +
      text.slice(0, 220) +
      "\nOptions: " +
      context +
      "\nAnswer with the letter.";
  const label = intent ? "FLAN-T5 intent" : "FLAN-T5 choice";
  const release = await decoderPool.acquire();
  if (!release) {
    emit({ inference: label, ok: false, ms: 0 });
    return;
  }
  try {
    const generate = await generator();
    const answer = await generate(prompt, {
      max_new_tokens: 8,
      do_sample: false,
    });
    const raw = String(
      (answer[0] as { generated_text: string }).generated_text,
    ).trim();
    const option = raw.match(/^\(?([A-D])\)?[.:]?$/i);
    const index = option
      ? letters.indexOf(option[1].toUpperCase())
      : labels.indexOf(raw.toLowerCase().replace(/[.!]+$/, ""));
    const name = index >= 0 ? labels[index] : undefined;
    emit({
      inference: label,
      ok: true,
      ms: Date.now() - start,
      suggestion: name ?? null,
    });
    return name;
  } catch {
    emit({ inference: label, ok: false, ms: Date.now() - start });
  } finally {
    release();
  }
}

// A generated phrase is a ranking hint only. It cannot change a filter or call a tool.
// Share only the pure ranking hint during overlapping requests. Results,
// errors, traces and confirmation remain scoped to the original request.
const focusing = new Map<string, Promise<{ meaning: string; event: any }>>();
let joined = 0;
export const focusStats = () => ({ active: focusing.size, joined });
export async function focus(text: string, emit: (e: any) => void) {
  if (!generative) return text;
  const started = Date.now();
  let task = focusing.get(text);
  const shared = !!task;
  if (!task) {
    let event: any;
    task = computeFocus(text, (e) => {
      event = e;
    })
      .then((meaning) => ({ meaning, event }))
      .finally(() => focusing.delete(text));
    focusing.set(text, task);
  } else joined++;
  const { meaning, event } = await task;
  if (event) emit({ ...event, shared, ms: Date.now() - started });
  return meaning;
}
async function computeFocus(text: string, emit: (e: any) => void) {
  if (!generative) return text;
  const start = Date.now();
  const release = await decoderPool.acquire();
  if (!release) {
    emit({ inference: "FLAN-T5", ok: false, ms: 0 });
    return text;
  }
  try {
    const generate = await generator();
    const answer = await generate(
      "Answer the question based on the context. Context: " +
        text +
        ". Question: What food would I like?",
      { max_new_tokens: 12, do_sample: false },
    );
    const phrase = String(
      (answer[0] as { generated_text: string }).generated_text,
    )
      .toLowerCase()
      .trim();
    const accepted =
      /^[a-z][a-z -]{2,63}$/.test(phrase) &&
      (" " + text.replace(/[^a-z -]/g, " ") + " ").includes(
        " " + phrase + " ",
      ) &&
      !/\b(no|not|without|avoid|except|exclude|nahi|bina|allerg\w*)\b/.test(
        text,
      );
    emit({
      inference: "FLAN-T5",
      ok: true,
      ms: Date.now() - start,
      focus: accepted ? phrase : null,
    });
    return accepted ? phrase : text;
  } catch {
    emit({ inference: "FLAN-T5", ok: false, ms: Date.now() - start });
    return text;
  } finally {
    release();
  }
}
