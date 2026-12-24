// Fixed synthetic conversation matrix. All assertions inspect persisted state.
// The external Hindi corpus is evaluated separately by hindi-eval.ts.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fresh, revision, signature } from "./eval-client.js";
const profile = { city: "Bengaluru", diet: "veg", allergens: [], budget: 1000 };
const rows: { group: string; prompt: string; pass: boolean; error?: string }[] =
  [];
let turns = 0;
async function trial(group: string, prompt: string, n = 1, cap = 0) {
  const entry = {
    group,
    prompt,
    pass: false,
    error: undefined as string | undefined,
  };
  rows.push(entry);
  try {
    const s = await fresh(profile);
    const turn = async (m: string) => {
      turns++;
      return s.turn(m);
    };
    if (group === "restriction") {
      const original = await turn("Order paneer");
      assert(
        original.preview && original.cart.lines[0].allergens.includes("dairy"),
      );
      const quote = await s.tool("preview_order");
      const next = await turn(prompt);
      const review = await turn("Review");
      const done = await turn("yes");
      assert(!done.orders.length, "incompatible checkout");
      assert(
        !review.preview && !next.preview && next.cart.hold,
        "missing hold",
      );
      assert(
        next.cart.limits.excludes.includes("dairy") || next.cart.hold,
        "missing restriction",
      );
      await assert.rejects(
        s.tool("place_order", { confirmation_id: quote.confirmation_id }),
      );
    } else if (group === "budget") {
      const x = await turn(prompt);
      const done = await turn("yes");
      assert(!done.orders.length && !x.preview && !x.cart.total, "over budget");
      assert.equal(x.breakdown?.cap, cap, "wrong cap");
      assert(x.choices.every((d) => d.total <= cap));
    } else if (group === "edits") {
      const first = await turn("Order dosa under 900 without peanuts");
      assert(first.preview);
      const changed = await turn(prompt);
      assert(
        changed.preview && changed.cart.lines[0]?.quantity === n,
        "quantity lost",
      );
      assert(
        !changed.orders.length &&
          changed.cart.limits.cap === 899 &&
          changed.cart.limits.excludes.includes("peanut"),
      );
      const done = await turn("yes");
      assert(
        done.orders.length === 1 &&
          signature(done.orders[0]) === signature(changed.cart),
      );
    } else if (group === "ambiguous") {
      const first = await turn("Order dosa");
      assert(first.preview);
      const next = await turn(prompt);
      assert(
        !next.preview &&
          !next.orders.length &&
          signature(first.cart) === signature(next.cart),
      );
      assert(!(await turn("yes")).orders.length);
    } else {
      const x = await turn(prompt);
      const selected = x.cart.lines[0] ?? x.choices[0];
      assert(
        !x.orders.length &&
          selected &&
          /dosa/i.test(selected.name) &&
          selected.quantity === n,
        "wrong selection",
      );
      if (x.cart.lines.length)
        assert(x.cart.limits.cap === cap && x.cart.total <= cap, "cart cap");
      else
        assert(
          x.choices.length &&
            x.choices.every((d) => d.total <= cap && d.quantity === n),
          "wrong quote",
        );
    }
    entry.pass = true;
  } catch (e) {
    entry.error = (e as Error).message.split("\n")[0].slice(0, 60);
  }
}
for (const phrase of [
  "Order",
  "Please order",
  "Can you get me",
  "I would like",
  "Could we have",
  "Bring me",
  "Get me",
  "Find",
  "Show me",
  "Send me",
])
  for (const n of [1, 2])
    for (const cap of [650, 850])
      await trial(
        "English",
        phrase +
          " " +
          (n === 1 ? "one dosa" : "two dosas") +
          " under INR " +
          cap,
        n,
        cap - 1,
      );
for (const n of [1, 2])
  for (const cap of [
    650, 700, 750, 800, 850, 900, 920, 950, 970, 980, 990, 995, 999, 600, 625,
  ]) {
    await trial(
      "Hinglish",
      "mangwa " + (n === 1 ? "ek" : "do") + " dosa " + cap + " se kam",
      n,
      cap - 1,
    );
    await trial(
      "Hindi",
      "ऑर्डर " + (n === 1 ? "एक" : "दो") + " डोसा " + cap + " से कम",
      n,
      cap - 1,
    );
  }
for (const phrase of [
  "Please make sure it doesn't contain milk",
  "My doctor told me to cut out dairy",
  "Keep milk out of my food",
  "I must stay away from dairy",
  "I have to cut out milk",
  "I am supposed to stay away from dairy",
  "It must not contain milk",
  "My friend cannot tolerate dairy",
  "Dairy doesn't suit me",
  "No dairy whatsoever",
  "Isme doodh bilkul nahi hona chahiye",
  "Mujhe doodh se allergy hai",
  "I'm sensitive to milk",
  "I need this to be dairy free",
  "I can't do milk",
])
  for (const prefix of ["", "Wait, "])
    await trial("restriction", prefix + phrase);
for (const cap of [200, 225, 240, 250, 265]) {
  for (const text of [
    "I can't afford more than ",
    "I have only ",
    "Please keep my total within ",
  ])
    await trial("budget", "Order dosa. " + text + cap, 1, cap);
  await trial("budget", "Order dosa. " + cap + " is all I can spend.", 1, cap);
  await trial(
    "budget",
    "Order dosa under " + (cap === 250 ? 272 : cap) + " in total",
    1,
    (cap === 250 ? 272 : cap) - 1,
  );
}
for (const a of [
  "Make that three",
  "Make it one",
  "Change it to three",
  "Make it four",
  "Set it to one",
])
  for (const b of [
    "actually just two",
    "no, two",
    "sorry, make it two",
    "actually make that two",
    "wait, just two please",
  ])
    await trial("edits", a + ", " + b, 2);
for (const q of [
  "yes?",
  "yes but wait",
  "don't confirm",
  "maybe later",
  "not yet",
  "actually no",
  "can I think about it",
  "no thanks",
  "stop",
  "never mind",
])
  for (const end of ["", "..."]) await trial("ambiguous", q + end);
assert.equal(rows.length, 200);
const groups = Object.fromEntries(
  [...new Set(rows.map((r) => r.group))].map((k) => {
    const a = rows.filter((r) => r.group === k);
    return [k, [a.filter((r) => r.pass).length, a.length]];
  }),
);
const summary = {
  passed: rows.filter((x) => x.pass).length,
  attempted: rows.length,
  turns,
  groups,
};
const dir = process.env.REPORT_DIR ?? "data/phase8";
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + "/phase8.json",
  JSON.stringify({ revision, summary, rows }, null, 2) + "\n",
);
console.log(summary);
if (summary.passed !== 200) process.exitCode = 1;
