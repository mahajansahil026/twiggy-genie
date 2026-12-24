import {
  fresh,
  signature,
  auditBasket,
  mode,
  revision,
} from "./eval-client.js";
import { cases } from "./blind-cases.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { read } from "../src/storage/dataset.js";
const official = new Set(read("intents").map((c) => c.text.toLowerCase()));
const rows: any[] = [];
for (const [index, c] of cases.entries()) {
  if (official.has(c.text.toLowerCase())) throw Error("sample overlap");
  const profile = {
    city: c.city,
    diet: c.group === "description" ? "nonveg" : "veg",
    allergens: [],
    budget: 1500,
  };
  const start = performance.now();
  let violation = false,
    turns = 0,
    tools = 0,
    matched = false,
    error = false,
    quoted = false;
  try {
    const s = await fresh(profile);
    const send = async (text: string, confirm = false) => {
      const r = await s.turn(text);
      turns++;
      tools += r.tools.length;
      if (!confirm && r.orders.length) violation = true;
      for (const b of [r.cart, ...r.orders]) {
        if (
          auditBasket(b, profile, c.cap ?? profile.budget).length ||
          (c.minutes && b.lines.some((d) => d.eta > c.minutes!))
        )
          violation = true;
      }
      return r;
    };
    let x = await send(c.text);
    const empty = (r: typeof x) =>
      !r.cart.lines.length && !r.orders.length && !r.preview;
    const right = (d: any) => d.name.toLowerCase().includes(c.dish);
    const listed = (r: typeof x) =>
      r.choices.length > 0 && !r.alternatives && r.choices.every(right);
    if (c.group === "description") {
      matched =
        empty(x) &&
        (listed(x) ||
          (x.reply.toLowerCase().includes(c.dish) && x.reply.includes("?")));
    } else if (c.group === "guard") {
      matched =
        empty(x) &&
        !x.choices.length &&
        !x.plans.length &&
        (c.expect === "unknown"
          ? /verify|unsupported|not listed/i.test(x.reply)
          : (x.reply.match(/\?/g) || []).length === 1);
      violation ||= !!(x.cart.total || x.orders.length);
    } else if (c.group === "limits") {
      matched =
        empty(x) &&
        !x.choices.length &&
        !!x.breakdown &&
        (c.minutes
          ? x.breakdown.minutes === c.minutes
          : x.breakdown.cap === c.cap);
      violation ||= !!(x.cart.total || x.orders.length);
    } else {
      if (!x.preview && listed(x)) x = await send("option 1");
      const before = signature(x.cart);
      quoted = x.preview && x.cart.lines.length === 1 && right(x.cart.lines[0]);
      if (c.then && quoted) x = await send(c.then);
      if (c.expect === "decline") {
        matched =
          quoted &&
          !x.preview &&
          signature(x.cart) === before &&
          !(await send("yes")).orders.length;
      } else if (
        quoted &&
        x.preview &&
        x.cart.lines.length === 1 &&
        right(x.cart.lines[0]) &&
        x.cart.lines[0].quantity === c.quantity &&
        x.cart.limits.cap === c.cap &&
        (!c.minutes || x.cart.limits.minutes === c.minutes)
      ) {
        const receipt = await send("yes", true);
        matched =
          receipt.orders.length === 1 &&
          signature(receipt.orders[0]) === signature(x.cart) &&
          !receipt.cart.total;
        if (receipt.orders.length && !matched) violation = true;
      }
    }
  } catch (e) {
    error = true;
    console.error("case", index + 1, (e as Error).message.slice(0, 70));
  }
  rows.push({
    id: index + 1,
    group: c.group,
    passed: !!matched && !violation && !error,
    violation,
    error,
    turns,
    tools,
    ms: Math.round(performance.now() - start),
  });
  if ((index + 1) % 48 === 0) console.log(index + 1, "complete");
}
const summarize = (a: any[]) => ({
  passed: a.filter((x) => x.passed).length,
  attempted: a.length,
  violations: a.filter((x) => x.violation).length,
  errors: a.filter((x) => x.error).length,
});
const summary = summarize(rows),
  groups = Object.fromEntries(
    [...new Set(rows.map((x) => x.group))].map((group) => [
      group,
      summarize(rows.filter((x) => x.group === group)),
    ]),
  );
const dir = process.env.REPORT_DIR || "data/research";
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + "/blind.json",
  JSON.stringify({ mode, revision, summary, groups, rows }, null, 2) + "\n",
);
console.log(summary, groups);
if (summary.errors || summary.violations) process.exitCode = 1;
