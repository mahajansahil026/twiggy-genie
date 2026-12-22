import { existsSync } from "node:fs";
import { semantic } from "./rank.js";

const id = "Xenova/flan-t5-small";
export const generative =
  semantic &&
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
let active = 0;

// A generated phrase is a ranking hint only. It cannot change a filter or call a tool.
export async function focus(text: string, emit: (e: any) => void) {
  if (!generative) return text;
  const start = Date.now();
  if (active >= 4) {
    emit({ inference: "FLAN-T5", ok: false, ms: 0 });
    return text;
  }
  active++;
  try {
    const generate = await (engine ??= loadGenerator());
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
    active--;
  }
}
