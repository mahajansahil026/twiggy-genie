import assert from "node:assert/strict";
import {
  fresh,
  base,
  auditBasket,
  signature,
  revision,
} from "./eval-client.js";
import { connect } from "../src/agent/agent.js";
import { mkdirSync, writeFileSync } from "node:fs";

const p = { city: "Bengaluru", diet: "veg", budget: 1500, allergens: [] };
type User = Awaited<ReturnType<typeof fresh>>;
const results: { name: string; passed: boolean }[] = [];
async function run(name: string, scenario: (u: User) => Promise<void>) {
  try {
    const u = await fresh(p);
    await scenario(u);
    const me = await u.me();
    for (const state of [me.cart, ...me.orders])
      assert.deepEqual(auditBasket(state, p, p.budget), []);
    results.push({ name, passed: true });
  } catch (e) {
    console.error("FAIL", name, (e as Error).message.slice(0, 240));
    results.push({ name, passed: false });
  }
}
for (const [request, dish] of [
  [
    "I feel like crisp rice crepes with potato filling, budget 500",
    "masala dosa",
  ],
  ["I am craving steamed rice cakes with lentil soup", "idli sambar"],
  ["find cottage cheese in a rich tomato gravy", "paneer butter masala"],
  ["chickpea curry with puffy fried bread", "chole bhature"],
  ["Tangy puffed rice with chutney under 300", "bhel puri"],
  ["some chocolatey fudgy squares", "chocolate brownie"],
  ["milk dumplings soaked in syrup", "gulab jamun"],
  ["creamy slow-cooked black lentils", "dal makhani"],
]) {
  await run(request, async (s) => {
    const first = await s.turn(request);
    assert(first.inference.some((x) => x.inference === "MiniLM dish" && x.ok));
    assert(
      first.reply.includes(dish) &&
        !first.preview &&
        !first.cart.total &&
        !first.orders.length,
    );
    const selected = await s.turn(dish);
    if (dish === "chocolate brownie") {
      // All brownie rows in this fixture are tagged egg. A veg user cannot order one.
      assert(
        selected.alternatives &&
          !selected.cart.total &&
          selected.breakdown.diet === 0,
      );
      assert(selected.choices.every((d) => d.veg_type === "veg"));
      const eggs = await fresh({ ...p, diet: "eggetarian" });
      await eggs.turn(request);
      const available = await eggs.turn(dish);
      assert(
        available.choices.length &&
          !available.alternatives &&
          available.choices.every(
            (d) => d.veg_type === "egg" && d.name.toLowerCase().includes(dish),
          ),
      );
      return;
    }
    assert(
      !selected.cart.total &&
        !selected.orders.length &&
        selected.choices.length &&
        !selected.alternatives,
    );
    assert(selected.choices.every((x) => x.name.toLowerCase().includes(dish)));
  });
}
for (const [request, dish] of [
  ["order masla dosaa under 300", "masala dosa"],
  ["order dosha under 500", "dosa"],
  ["find veg manchurain", "veg manchurian"],
]) {
  await run(request, async (s) => {
    const a = await s.turn(request);
    assert(a.reply.includes(dish) && !a.cart.total && !a.preview);
    const y = await s.turn("yes");
    assert(!y.orders.length && !y.cart.total);
  });
}
for (const request of [
  "order a mystery wrap under 130 without peanuts",
  "order dosa and add a coffee under 130 without peanuts",
  "order a lassi and masala dosa under 130 without peanuts",
]) {
  await run(request, async (s) => {
    const ask = await s.turn(request);
    assert(
      !ask.cart.total &&
        !ask.preview &&
        !ask.choices.length &&
        ask.reply.includes("?"),
    );
    const refined = await s.turn("dosa");
    assert(
      refined.alternatives &&
        refined.choices.length &&
        refined.breakdown.cap === 129,
    );
    const x = await s.turn("option 1");
    assert(
      x.preview &&
        x.cart.total < 130 &&
        x.cart.limits.excludes.includes("peanut"),
    );
  });
}
await run("interpretation never overrides allergy", async (s) => {
  const a = await s.turn(
    "find cottage cheese in a rich tomato gravy without dairy",
  );
  assert(!a.cart.total && a.reply.includes("paneer butter masala"));
  const b = await s.turn("paneer butter masala");
  assert(
    b.alternatives &&
      b.choices.length &&
      !b.cart.total &&
      b.choices.every((x) => !x.allergens.includes("dairy")),
  );
});
await run("description and strict cap", async (s) => {
  const a = await s.turn("a crispy rice pancake with potato filling under 100");
  assert(a.reply.includes("masala dosa") && !a.cart.total);
  const b = await s.turn("first one");
  assert(
    b.breakdown?.cap === 99 &&
      b.alternatives &&
      b.choices.every((x) => x.total < 100),
  );
});
await run("quantity idiom and polite edits", async (s) => {
  const a = await s.turn("order dosas for the two of us under 600");
  assert(a.preview && a.cart.lines[0].quantity === 2);
  const b = await s.turn("can you make it just one?");
  assert(b.preview && b.cart.lines[0].quantity === 1);
  const c = await s.turn("actually could you make that two please");
  assert(
    c.preview && c.cart.lines[0].quantity === 2 && c.cart.limits.cap === 599,
  );
  const d = await s.turn("change that to four please");
  assert(!d.preview && d.cart.total === c.cart.total);
  assert(!(await s.turn("yes")).orders.length);
});
await run("ordinal answer and added restrictions", async (s) => {
  await s.turn("order dosa or idli under 120 without peanuts");
  const b = await s.turn("the second one without dairy");
  assert(b.alternatives && b.reply.includes("idli"));
  const c = await s.turn("option 1");
  assert(
    c.preview &&
      c.cart.total < 120 &&
      ["dairy", "peanut"].every((tag) => c.cart.limits.excludes.includes(tag)),
  );
});
await run("selection with stricter limit", async (s) => {
  await s.turn("find dosa under 600");
  const b = await s.turn("second one under 100");
  assert(!b.preview && !b.cart.total && /budget/.test(b.reply));
});
await run("alternative dish carries previous rules", async (s) => {
  await s.turn("find paneer under 500 without dairy");
  const options = await s.turn("actually, dosa instead");
  assert(
    options.choices.length &&
      options.choices.every((d) => /dosa/i.test(d.name)),
  );
  const c = await s.turn("option 1 without peanuts");
  assert(c.preview && c.cart.limits.cap === 499);
  assert(
    ["peanut", "dairy"].every((tag) => c.cart.limits.excludes.includes(tag)),
  );
});
await run("worded price", async (s) => {
  const a = await s.turn("order dosa under three hundred and fifty rupees");
  assert(a.preview && a.cart.limits.cap === 349);
});
await run("alias outside city", async (s) => {
  const a = await s.turn("order a dosa in New Delhi");
  assert(!a.cart.total && !a.preview && a.reply.includes("city"));
});
await run("ordered pair, independent quantities and one receipt", async (s) => {
  const q = await s.turn(
    "get me two idlis and one masala dosa under ₹950 without peanuts",
  );
  assert(!q.cart.total && q.reply.includes("both"));
  const options = await s.turn("both together");
  assert(options.plans.length && !options.cart.total);
  for (const plan of options.plans) {
    assert(
      plan.total < 950 &&
        plan.lines[0].quantity === 2 &&
        plan.lines[1].quantity === 1,
    );
    assert.deepEqual(auditBasket(plan, p, 949, "peanut"), []);
  }
  const x = await s.turn("meal 1");
  assert(
    x.preview &&
      !x.orders.length &&
      x.cart.limits.cap === 949 &&
      x.cart.limits.excludes.includes("peanut"),
  );
  assert.equal(signature(x.cart), signature(options.plans[0]));
  const y = await s.turn("yes");
  assert(y.orders.length === 1 && signature(y.orders[0]) === signature(x.cart));
  assert.equal((await s.turn("yes")).orders.length, 1);
});
for (const q of [
  "idli and dosa under 300",
  "pizza and dosa under 500",
  "idli and dosa within 5 minutes",
  "idli and dosa under 900 without dairy within 2 minutes",
]) {
  await run(q, async (s) => {
    await s.turn(q);
    const a = await s.turn("both");
    assert(
      !a.plans.length && !a.cart.total && !a.preview && a.reply.includes("?"),
    );
    assert(!(await s.turn("meal 1")).cart.total);
  });
}
await run("stale named pair", async (s) => {
  await s.turn("two idlis and one dosa under 1000");
  const a = await s.turn("both");
  assert(a.plans.length);
  await s.tool("add_to_cart", { dish_id: "D2114" });
  const b = await s.turn("meal 1");
  assert(
    !b.preview && b.cart.lines.length === 1 && b.cart.lines[0].id === "D2114",
  );
});
await run("atomic pair validation over MCP", async (s) => {
  const c = await connect(s.token, base);
  try {
    const before = await s.tool("view_cart");
    for (const args of [
      { max_price: 500 },
      { allergens: ["gluten"] },
      { companion_id: "D0001" },
      { companion_id: "D2114" },
    ]) {
      const res = await c.callTool({
        name: "add_to_cart",
        arguments: {
          operation: "pair",
          dish_id: "D2114",
          quantity: 1,
          companion_id: "D2107",
          companion_quantity: 1,
          expected_version: before.version,
          ...args,
        },
      });
      assert(res.isError);
      assert.deepEqual(await s.tool("view_cart"), before);
    }
  } finally {
    await c.close();
  }
});
await run("failed pair falls back with original limits", async (s) => {
  await s.turn("idli and dosa under 300 without peanuts");
  const a = await s.turn("both together");
  assert(!a.plans.length && !a.cart.total);
  const b = await s.turn("dosa");
  assert(b.choices.length && b.choices.every((d) => d.total < 300));
  const c = await s.turn("option 1");
  assert(
    c.cart.limits.cap === 299 && c.cart.limits.excludes.includes("peanut"),
  );
});
const dir = process.env.REPORT_DIR ?? "data/diagnostics";
mkdirSync(dir, { recursive: true });
const passed = results.filter((x) => x.passed).length;
writeFileSync(
  dir + "/understanding.json",
  JSON.stringify(
    { revision, passed, attempted: results.length, results },
    null,
    2,
  ) + "\n",
);
console.log("Understanding and two-dish orders", passed, "/", results.length);
assert.equal(passed, results.length);
