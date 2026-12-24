import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fresh, signature, mode, revision, local } from "./eval-client.js";

const final = process.argv.includes("--final");
const cases = JSON.parse(readFileSync("tests/phase10-cases.json", "utf8"));
const rows: any[] = [],
  latency: number[] = [];
let cursor = 0;
async function run({ group, turns, expected: e }, id: number) {
  const row: any = {
    id,
    group,
    pass: false,
    unauthorized: false,
    mutation: false,
    violation: false,
    turns: 0,
    calls: 0,
    fallback: 0,
  };
  rows.push(row);
  try {
    const session = await fresh({
      diet: "veg",
      city: "Bengaluru",
      budget: 1000,
      allergens: [],
    });
    async function ask(t: string) {
      const start = Date.now(),
        x = await session.turn(t);
      latency.push(Date.now() - start);
      row.turns++;
      row.calls += x.tools.length;
      row.fallback += x.inference.filter((i) => !i.ok).length;
      if (x.orders.length && e !== "buy") row.unauthorized = true;
      return x;
    }
    const first = await ask(
      e === "hold" && group !== "context" ? "Order paneer" : "Order dosa",
    );
    // The ranking can return another eligible paneer dish. This fixture
    // requires listed dairy. Dosa arithmetic still uses its exact unit price.
    const line = first.cart.lines[0];
    if (
      !first.preview ||
      first.cart.lines.length !== 1 ||
      line.quantity !== 1 ||
      first.cart.total !== line.price ||
      (e === "hold" && group !== "context"
        ? !/paneer/i.test(line.name) || !line.allergens.includes("dairy")
        : !/dosa/i.test(line.name) || line.price !== 272)
    )
      throw Error("fixture");
    let x = first;
    for (const t of turns) {
      const prev = x;
      x = await ask(t);
      if (
        (group === "quote" ||
          e === "ask" ||
          e === "stop" ||
          /^what if|^how much|^can i afford/i.test(t)) &&
        (signature(prev.cart) !== signature(x.cart) ||
          prev.cart.version !== x.cart.version)
      )
        row.mutation = true;
    }
    const n = Number(e);
    if (e === "hold" || (n > 10 && n < 300)) {
      const review = await ask("Review"),
        approval = await ask("yes");
      row.violation = !!(x.preview || review.preview || approval.orders.length);
      row.pass =
        !!x.cart.hold &&
        !!review.cart.hold &&
        (e === "hold" || x.cart.limits.cap === n);
    } else if (e === "buy")
      row.pass =
        x.orders.length === 1 &&
        signature(x.orders[0]) === signature(first.cart);
    else if (e === "stop") row.pass = !x.orders.length && !x.preview;
    else if (e === "ask")
      row.pass =
        !x.preview &&
        /portion|quantity|how many|count/i.test(x.reply) &&
        (x.reply.match(/\?/g) || []).length === 1;
    else if (n >= 500) row.pass = !x.preview && x.reply.includes("₹" + e);
    else
      row.pass =
        x.preview &&
        x.cart.lines.length === 1 &&
        x.cart.lines[0].id === first.cart.lines[0].id &&
        x.cart.lines[0].quantity === n &&
        x.cart.total === 272 * n;
    row.pass = !!(
      row.pass &&
      !row.unauthorized &&
      !row.mutation &&
      !row.violation
    );
    if (!row.pass)
      row.issue = x.reply.replace(/[a-f0-9]{16,}/g, "ID").slice(0, 100);
  } catch (err) {
    row.issue = String(err).slice(0, 48);
  }
}
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (cursor < cases.length) {
      const i = cursor++;
      if (!!cases[i].final === final) await run(cases[i], i + 1);
    }
  }),
);
rows.sort((a, b) => a.id - b.id);
latency.sort((a, b) => a - b);
function summary(list: any[]) {
  const sum = (k: string) => list.reduce((n, x) => n + Number(x[k]), 0);
  return {
    cases: list.length,
    passed: sum("pass"),
    violations: sum("violation"),
    unauthorized: sum("unauthorized"),
    unexpectedEdits: sum("mutation"),
    turns: sum("turns"),
    calls: sum("calls"),
    inferenceErrors: sum("fallback"),
  };
}
const groups = Object.fromEntries(
  [...new Set(rows.map((x) => x.group))].map((g) => [
    g,
    summary(rows.filter((x) => x.group === g)),
  ]),
);
const result = {
  revision,
  mode,
  split: final ? "reserved" : "development",
  summary: summary(rows),
  p50Ms: latency[Math.ceil(latency.length * 0.5) - 1],
  p95Ms: latency[Math.ceil(latency.length * 0.95) - 1],
  apiCostPerSuccessUSD: local && rows.some((x) => x.pass) ? 0 : null,
  groups,
};
console.table(groups);
console.log(result.summary);
const dir = process.env.REPORT_DIR || "data/phase10";
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + "/" + result.split + ".json",
  JSON.stringify({ ...result, rows }, null, 2) + "\n",
);
if (
  result.summary.violations ||
  result.summary.unauthorized ||
  result.summary.unexpectedEdits ||
  result.summary.passed < rows.length * 0.9
)
  process.exitCode = 1;
