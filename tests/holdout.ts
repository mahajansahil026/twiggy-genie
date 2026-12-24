// Preserve all takeaway order/query test IDs, with no manual selection.
// Compares intent classification only. No order, payment or restaurant assumptions.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const source =
  "https://raw.githubusercontent.com/pswietojanski/slurp/8eb16545762be97ace75334109d73824217311f1/dataset/slurp/test.jsonl";
const sha256 =
  "fe3449af69b42fda7163345482556066c35a80f7e552a6d67e212a0e2f0783cc";
const path = "data/slurp-test.jsonl";
const bytes = existsSync(path)
  ? readFileSync(path)
  : Buffer.from(
      await (
        await fetch(source, { signal: AbortSignal.timeout(45000) })
      ).arrayBuffer(),
    );
assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256);
const examples = bytes
  .toString()
  .trim()
  .split("\n")
  .map((x) => JSON.parse(x))
  .filter((x) => ["takeaway_order", "takeaway_query"].includes(x.intent));
assert.equal(examples.length, 54);
const { classifyRequest } = await import("../src/agent/intent.js");
const rows: any[] = [];
for (const item of examples) {
  const expected = item.intent === "takeaway_order" ? "order" : "query";
  const prediction = await classifyRequest(
    item.sentence.toLowerCase(),
    () => {},
  );
  const actual = prediction.action;
  rows.push({
    id: item.slurp_id,
    expected,
    actual,
    passed: expected === actual,
  });
}
const counts = Object.fromEntries(
  ["order", "query"].map((k) => {
    const group = rows.filter((x) => x.expected === k);
    return [
      k,
      {
        attempted: group.length,
        correct: group.filter((x) => x.passed).length,
      },
    ];
  }),
);
const summary = {
  attempted: rows.length,
  correct: rows.filter((x) => x.passed).length,
  abstained: rows.filter((x) => x.actual === "uncertain").length,
  counts,
};
const dir = process.env.REPORT_DIR || "data/phase7";
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + "/holdout.json",
  JSON.stringify(
    {
      source,
      sha256,
      task: "SLURP English test, order vs enquiry only",
      summary,
      rows,
    },
    null,
    2,
  ) + "\n",
);
console.log(summary);
