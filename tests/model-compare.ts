// Run each decoder in an isolated Node process. Labels are sorted so the
// classifiers cannot win by always picking MiniLM's first-ranked dish.
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { clues } from "./blind-cases.js";
import assert from "node:assert/strict";
const dir = process.env.REPORT_DIR || "data/research";
mkdirSync(dir, { recursive: true });
const path = (k: string) => dir + "/comparison-" + k + ".json";
if (!process.argv.includes("--worker")) {
  const summaries: any[] = [];
  for (const size of ["small", "base"]) {
    const r = spawnSync(
      process.execPath,
      ["--import", "tsx", "tests/model-compare.ts", "--worker"],
      { stdio: "inherit", env: { ...process.env, LOCAL_FOCUS: size } },
    );
    assert.equal(r.status, 0);
    const { summary } = JSON.parse(readFileSync(path(size), "utf8"));
    summaries.push(summary);
  }
  writeFileSync(
    dir + "/models.json",
    JSON.stringify(
      { source: "Local CPU • 48 synthetic descriptions", summaries },
      null,
      2,
    ) + "\n",
  );
} else {
  const { classify, generative } = await import("../src/agent/focus.js");
  const { foodPhrase, shortlist, resolve, descriptions } =
    await import("../src/agent/understanding.js");
  assert(generative, "Install research weights with npm run model -- --base");
  const size = process.env.LOCAL_FOCUS!,
    rows: any[] = [];
  // Exclude model loading from steady-state inference timings.
  const warm = await shortlist("a plate of assorted vegetables");
  await classify(
    "a plate of assorted vegetables",
    warm.map((x) => x.name).sort(),
    () => {},
  );
  for (const { dish, text } of clues) {
    const start = performance.now();
    const list = await shortlist(text);
    const ranked = performance.now();
    const labels = list.map((x) => x.name).sort();
    let ok = false;
    const vote = await classify(
      foodPhrase(text),
      labels,
      (e) => (ok = e.ok),
      descriptions,
    );
    assert(ok);
    const end = performance.now();
    const decision = resolve(list, vote);
    rows.push({
      id: rows.length + 1,
      expected: dish,
      top: list[0].name,
      labels,
      vote: vote ?? null,
      decision,
      encoderMs: +(ranked - start).toFixed(1),
      decoderMs: +(end - ranked).toFixed(1),
    });
  }
  const count = (f: any) => rows.filter(f).length;
  const median = (field: string) =>
    rows.map((x) => x[field]).sort((a, b) => a - b)[
      Math.floor(rows.length / 2)
    ];
  const summary = {
    size,
    attempted: rows.length,
    shortlistRecall: count((x) => x.labels.includes(x.expected)),
    miniLM: count((x) => x.top === x.expected),
    decoder: count((x) => x.vote === x.expected),
    abstained: count((x) => !x.vote),
    hybridFirst: count((x) => x.decision.choices[0] === x.expected),
    hybridShown: count((x) => x.decision.choices.includes(x.expected)),
    medianEncoderMs: median("encoderMs"),
    medianDecoderMs: median("decoderMs"),
    peakMiB: Math.round(process.resourceUsage().maxRSS / 1024),
  };
  console.log(summary);
  writeFileSync(path(size), JSON.stringify({ summary, rows }, null, 2) + "\n");
}
