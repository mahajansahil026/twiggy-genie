import { features, scoreHindi } from "./hindi-features.js";
import { hindiHead } from "./hindi-weights.js";
// Advisory only. A label cannot translate a dish, relax a constraint or approve.
export function hindiIntent(text: string) {
  const margin = scoreHindi(hindiHead, features(text));
  return {
    action:
      Math.abs(margin) < 0.2
        ? ("uncertain" as const)
        : margin > 0
          ? ("order" as const)
          : ("query" as const),
    source: "hindi" as const,
    margin: +Math.abs(margin).toFixed(3),
    vote: null,
  };
}
