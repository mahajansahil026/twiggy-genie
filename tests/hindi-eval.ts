// Amazon MASSIVE v1.1, Hindi text, CC BY 4.0. No recording or worker identifiers.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { features, scoreHindi } from "../src/agent/hindi-features.js";
const source =
  "https://amazon-massive-nlu-dataset.s3.amazonaws.com/amazon-massive-dataset-1.1.tar.gz";
const path = "data/phase8/massive.tgz";
const digest =
  "5ec38fdc3a424ba4ce85de7f8c2ac0a3a8838417f1df60a4a8cc5ea4fd1e700c";
fs.mkdirSync("data/phase8", { recursive: true });
if (!fs.existsSync(path)) {
  const res = await fetch(source, { signal: AbortSignal.timeout(120000) });
  assert(res.ok);
  fs.writeFileSync(path, new Uint8Array(await res.arrayBuffer()));
}
const bytes = execFileSync("tar", ["-xOf", path, "1.1/data/hi-IN.jsonl"], {
  maxBuffer: 40000000,
});
assert.equal(createHash("sha256").update(bytes).digest("hex"), digest);
const rows = bytes
  .toString()
  .trim()
  .split("\n")
  .map((s) => JSON.parse(s))
  .filter((d) => /^takeaway_(order|query)$/.test(d.intent))
  .map((d) => ({
    split: d.partition,
    text: d.utt,
    y: d.intent === "takeaway_order" ? 1 : -1,
  }));
const train = rows
    .filter((d) => d.split === "train")
    .map((d) => ({ ...d, f: features(d.text) })),
  dev = rows.filter((d) => d.split === "dev");
assert(train.length === 257 && dev.length === 44);
function fit(lambda: number) {
  const weights = Array(4096).fill(0) as number[];
  let bias = 0;
  for (let epoch = 0; epoch < 240; epoch++) {
    const grad = weights.map((v) => v * lambda);
    let b = 0;
    for (const { f, y } of train) {
      const val =
        -y /
        ((1 + Math.exp(y * scoreHindi({ weights, bias }, f))) * train.length);
      for (const [k, v] of f) grad[k] += v * val;
      b += val;
    }
    bias -= 5 * b;
    for (let j = 0; j < weights.length; j++) weights[j] -= 5 * grad[j];
  }
  const model = {
    weights: weights.map((v) => +v.toFixed(5)),
    bias: +bias.toFixed(5),
  };
  const margins = dev.map((d) => scoreHindi(model, features(d.text)) * d.y);
  return {
    lambda,
    model,
    correct: margins.filter((v) => v > 0).length,
    loss:
      margins.reduce((sum, x) => sum + Math.log1p(Math.exp(-x)), 0) /
      dev.length,
  };
}
if (process.argv.includes("--train")) {
  const fits = [0.0001, 0.001, 0.01].map(fit).sort((a, b) => a.loss - b.loss);
  const { model } = fits[0];
  fs.writeFileSync(
    "src/agent/hindi-weights.ts",
    "// Derived from Amazon MASSIVE v1.1 Hindi (CC BY 4.0). See PHASE8-WALKTHROUGH.md.\nexport const hindiHead=" +
      JSON.stringify(model) +
      ";\n",
  );
  const validation = {
    source,
    digest,
    train: train.length,
    dev: dev.length,
    candidates: fits.map(({ lambda, correct, loss }) => ({
      lambda,
      correct,
      loss,
    })),
  };
  fs.writeFileSync(
    "reports/phase8/hindi-dev.json",
    JSON.stringify(validation, null, 2) + "\n",
  );
  console.log(validation.candidates);
} else {
  const { hindiIntent } = await import("../src/agent/hindi-intent.js");
  const test = rows.filter((d) => d.split === "test");
  assert.equal(test.length, 57);
  const byLabel = ["order", "query"].map((expected) => {
    const group = test.filter((x) => x.y === (expected === "order" ? 1 : -1)),
      actions = group.map((d) => hindiIntent(d.text).action);
    return {
      expected,
      attempted: group.length,
      correct: actions.filter((x) => x === expected).length,
      uncertain: actions.filter((x) => x === "uncertain").length,
    };
  });
  const summary = {
    source,
    digest,
    task: "Hindi takeaway order or enquiry only",
    attempted: test.length,
    correct: byLabel[0].correct + byLabel[1].correct,
    byLabel,
  };
  const dir = process.env.REPORT_DIR || "data/phase8";
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    dir + "/hindi-test.json",
    JSON.stringify(summary, null, 2) + "\n",
  );
  console.log(summary);
}
