import { reserveCap } from "./recovery.js";
import { encode, semantic } from "./rank.js";
const prompts = [
  "I have limited money left to pay for this order",
  "I can only afford to spend this much on dinner",
  "Please do not go over my spending limit",
  "Tell me how much this order costs",
  "Show me cheaper food options",
  "Change the quantity in my shopping cart",
];
let examples: Promise<number[][]> | undefined;
// An unclear financial warning can pause an order but never authorizes it or
// guesses a cap. Explicit limits are handled by the numeric parser.
export async function uncertainBudget(
  t: string,
  cap: number | undefined,
  emit: (e: any) => void,
) {
  if (
    /^(?:show|search|find|compare|how much|what if|what is|which|suggest|recommend)\b/.test(
      t,
    )
  )
    return false;
  if (
    /\b(?:save|reserve|set aside|keep .+ aside)\b/.test(t) &&
    /\b(?:budget|rupees?|spend|cash)\b/.test(t) &&
    reserveCap(t) == null
  )
    return true;
  if (cap != null) return cap <= 0;
  if (
    /\b(?:wallet|can (?:only )?(?:spend|afford|pay)|out of cash|only have|spending limit|cash left|running low on money|mere paa?ss? (?:bas|sirf))\b/.test(
      t,
    ) &&
    !/\b(?:mins?|minutes?|people|guests?|hours?)\b/.test(t)
  )
    return true;
  if (
    !/\b(?:paycheck|funds|money|broke|finances|short of|balance|savings|pocket|cash|rupees|rupaye|paisa|paise)\b/.test(
      t,
    )
  )
    return false;
  if (!semantic) return true;
  const start = Date.now();
  try {
    const anchors = await (examples ??= encode(prompts).catch((e) => {
      examples = undefined;
      throw e;
    }));
    const [v] = await encode([t]);
    const scores = anchors.map((a) => a.reduce((s, n, i) => s + n * v[i], 0));
    const margin =
      Math.max(...scores.slice(0, 3)) - Math.max(...scores.slice(3));
    emit({
      inference: "MiniLM spending warning",
      ok: true,
      ms: Date.now() - start,
      margin: +margin.toFixed(3),
    });
    return margin >= -0.03 || /\d/.test(t);
  } catch {
    emit({
      inference: "MiniLM spending warning",
      ok: false,
      ms: Date.now() - start,
    });
    return true;
  }
}
