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
async function run(
  name: string,
  scenario: (u: User) => Promise<void>,
  budget = p.budget,
) {
  try {
    const u = await fresh({ ...p, budget });
    await scenario(u);
    const me = await u.me();
    for (const state of [me.cart, ...me.orders])
      assert.deepEqual(auditBasket(state, p, budget), []);
    results.push({ name, passed: true });
  } catch (e) {
    console.error("FAIL", name, (e as Error).message.slice(0, 240));
    results.push({ name, passed: false });
  }
}

async function denied(
  s: User,
  name: string,
  args: Record<string, unknown>,
  pattern: RegExp,
) {
  const c = await connect(s.token, base);
  try {
    const result = await c.callTool({ name, arguments: args });
    assert(result.isError);
    assert.match((result.content as any)[0].text, pattern);
  } finally {
    await c.close();
  }
}
for (const answer of ["Yes?", "confirm?", "yes...", "हाँ?", "place order?"]) {
  await run("question needs review • " + answer, async (s) => {
    await s.tool("add_to_cart", { dish_id: "D2114" });
    assert((await s.turn("review")).preview);
    const x = await s.turn(answer);
    assert(!x.orders.length && !x.preview && x.cart.total === 272);
    assert(!(await s.turn("yes")).orders.length);
  });
}
await run(
  "explicit refusal cancels the second MCP approval",
  async (s) => {
    await s.tool("add_to_cart", { dish_id: "D2114", quantity: 8 });
    const { confirmation_id } = await s.tool("preview_order");
    const { second_confirmation_id } = await s.tool("place_order", {
      confirmation_id,
    });
    assert(second_confirmation_id);
    const x = await s.turn("not now");
    assert(x.cart.total === 2176 && !x.orders.length);
    await denied(
      s,
      "place_order",
      { confirmation_id, second_confirmation_id },
      /INVALID_PREVIEW/,
    );
    assert(!(await s.me()).orders.length);
  },
  3000,
);
await run(
  "an ambiguous second yes cannot authorize a high-value order",
  async (s) => {
    await s.tool("add_to_cart", { dish_id: "D2114", quantity: 8 });
    await s.turn("review");
    assert((await s.turn("yes")).preview);
    assert(!(await s.turn("yes?")).orders.length);
    assert(!(await s.turn("yes")).orders.length);
    await s.turn("review");
    const first = await s.turn("yes");
    assert(first.preview && !first.orders.length);
    assert.equal((await s.turn("yes")).orders.length, 1);
  },
  3000,
);
await run(
  "food restriction before shopping survives unrelated turns and MCP",
  async (s) => {
    await s.turn("I'm allergic to milk");
    await s.turn("what's in my cart");
    const results = await s.turn("show me something spicy");
    assert(
      results.choices.length &&
        results.choices.every((d: any) => !d.allergens.includes("dairy")),
    );
    const next = await s.turn("order paneer");
    assert(
      !next.cart.total &&
        !next.preview &&
        next.cart.limits.excludes.includes("dairy"),
    );
    const other = await s.tool("search_restaurants", { query: "paneer" });
    assert.equal(other.count, 0);
    assert(!(await s.turn("yes")).orders.length);
  },
);
await run(
  "unknown restriction stays blocked even when the basket starts empty",
  async (s) => {
    const update = await s.turn("I have a sesame allergy");
    assert(update.cart.hold && !update.cart.hold.can_replace);
    const x = await s.turn("order dosa");
    assert(!x.preview && !x.choices.length && !x.cart.total);
    await denied(s, "add_to_cart", { dish_id: "D2114" }, /CHECKOUT_PAUSED/);
    assert(!(await s.turn("clear cart")).cart.hold);
  },
);
for (const note of [
  "I forgot to mention I'm allergic to dairy",
  "I'm dairy intolerant",
  "I have a severe allergy to dairy",
]) {
  await run(note, async (s) => {
    const original = await s.turn("order paneer");
    const x = await s.turn(note);
    assert(
      x.cart.hold?.can_replace && x.cart.limits.excludes.includes("dairy"),
    );
    assert.equal(signature(original.cart), signature(x.cart));
    assert(!(await s.turn("review")).preview);
  });
}
await run("conditional yes tightens price before consent", async (s) => {
  await s.turn("order dosa");
  const state = await s.turn("yes only if under ₹200");
  assert(
    state.cart.hold && state.cart.limits.cap === 199 && !state.orders.length,
  );
  assert(!(await s.turn("review")).preview);
});
await run(
  "unverified ingredient cannot be bypassed via replacement",
  async (s) => {
    const x = await s.turn("order paneer");
    const blocked = await s.turn("avoid paneer");
    assert(blocked.cart.hold && !blocked.cart.hold.can_replace);
    const offer = await s.turn("replace paneer with dosa");
    assert(!offer.preview && !offer.choices.length);
    assert.equal(signature(x.cart), signature(offer.cart));
  },
);
await run(
  "held replacement is quoted, selected and then confirmed",
  async (s) => {
    await s.turn("order paneer under 500");
    const before = await s.turn("I am allergic to dairy");
    const result = await s.turn("find a replacement");
    assert(result.choices.length && !result.preview);
    assert.deepEqual(result.cart, before.cart);
    for (const d of result.choices)
      assert(
        d.cart_total === d.price &&
          d.cart_total < 500 &&
          !d.allergens.includes("dairy"),
      );
    const done = await s.turn("option 1");
    assert(done.preview && !done.cart.hold && !done.orders.length);
    assert.equal(done.cart.lines[0].id, result.choices[0].id);
    const order = await s.turn("yes");
    assert.equal(order.orders.length, 1);
    assert.deepEqual(auditBasket(order.orders[0], p, 499, "dairy"), []);
  },
);
await run(
  "replacements keep quantity and require a current version",
  async (s) => {
    await s.tool("add_to_cart", { dish_id: "D2114", quantity: 2 });
    const before = await s.turn("under 300");
    const compare = await s.turn("find a replacement");
    assert(
      compare.choices.length &&
        compare.choices.every(
          (d: any) => d.quantity === 2 && d.cart_total < 300,
        ),
    );
    const change = {
      operation: "swap",
      replace_dish_id: "D2114",
      dish_id: compare.choices[0].id,
    };
    await denied(
      s,
      "add_to_cart",
      { ...change, quantity: 2 },
      /CHECKOUT_PAUSED/,
    );
    await denied(
      s,
      "add_to_cart",
      { ...change, quantity: 1, expected_version: before.cart.version },
      /CHECKOUT_PAUSED/,
    );
    await denied(
      s,
      "add_to_cart",
      {
        ...change,
        quantity: 2,
        dish_id: "D2102",
        expected_version: before.cart.version,
      },
      /CHECKOUT_PAUSED|BUDGET_EXCEEDED/,
    );
    assert.deepEqual((await s.me()).cart, before.cart);
    await s.tool("add_to_cart", { operation: "restrict", max_price: 120 });
    const stale = await s.turn("swap 1");
    assert(!stale.preview && stale.cart.total === 544 && stale.cart.hold);
  },
);
await run("switching restaurant is stated, never automatic", async (s) => {
  await s.tool("add_to_cart", {
    dish_id: "D2114",
    quantity: 2,
    max_price: 900,
  });
  const r = await s.turn("replace dosa with paneer");
  assert.match(r.reply, /changes the restaurant/);
  assert(
    r.choices.length &&
      r.choices.every(
        (d: any) =>
          /paneer/i.test(d.name) && d.quantity === 2 && d.cart_total <= 900,
      ),
  );
  assert.equal(r.cart.lines[0].id, "D2114");
  const y = await s.turn("yes");
  assert(y.cart.lines[0].id === "D2114" && !y.orders.length);
  await s.turn("change that to paneer");
  const changed = await s.turn("swap 1");
  assert(
    changed.preview &&
      changed.cart.lines[0].quantity === 2 &&
      /paneer/i.test(changed.cart.lines[0].name),
  );
});
await run(
  "multi-line swap only changes the named dish at the same venue",
  async (s) => {
    await s.tool("add_to_cart", { dish_id: "D2114" });
    await s.tool("add_to_cart", { dish_id: "D2107" });
    const first = await s.turn("swap dosa for paneer");
    assert(!first.choices.length);
    const next = await s.turn("replace the dosa with idli without peanuts");
    assert(
      next.choices.length &&
        next.choices.every(
          (d: any) =>
            d.restaurant_id === "R085" &&
            /idli/i.test(d.name) &&
            d.cart_total === 272 + d.price,
        ),
    );
    const swapped = await s.turn("option 1");
    assert(
      swapped.preview &&
        swapped.cart.lines.length === 2 &&
        swapped.cart.limits.excludes.includes("peanut"),
    );
    assert(swapped.cart.lines.some((d: any) => d.id === "D2107"));
  },
);
await run("single-line pronouns stay unambiguous", async (s) => {
  await s.tool("add_to_cart", { dish_id: "D2114" });
  assert.equal((await s.turn("quantity 2")).cart.total, 544);
  assert.equal((await s.turn("remove it")).cart.total, 0);
  await s.tool("add_to_cart", { dish_id: "D2114" });
  await s.tool("add_to_cart", { dish_id: "D2107" });
  const ambiguous = await s.turn("remove that");
  assert(ambiguous.reply.includes("?") && ambiguous.cart.lines.length === 2);
});
await run("shared baskets cannot be moved to another venue", async (s) => {
  await s.tool("add_to_cart", { dish_id: "D2114" });
  assert(
    (
      await fetch(base + "/api/invite", {
        method: "POST",
        headers: { Authorization: "Bearer " + s.token },
      })
    ).ok,
  );
  const x = await s.turn("change dosa to paneer");
  assert(!x.choices.length && !x.preview && x.cart.sharing);
  const change = await s.turn("my budget is 100");
  assert(change.cart.hold && !change.cart.hold.can_replace);
  await denied(
    s,
    "add_to_cart",
    {
      operation: "swap",
      replace_dish_id: "D2114",
      dish_id: "D2102",
      expected_version: change.cart.version,
    },
    /CHECKOUT_PAUSED/,
  );
});
const dir = process.env.REPORT_DIR ?? "data/diagnostics";
mkdirSync(dir, { recursive: true });
const passed = results.filter((x) => x.passed).length;
writeFileSync(
  dir + "/checkout.json",
  JSON.stringify(
    { revision, passed, attempted: results.length, results },
    null,
    2,
  ) + "\n",
);
console.log(
  "Consent, order memory and replacements",
  passed,
  "/",
  results.length,
);
assert.equal(passed, results.length);
