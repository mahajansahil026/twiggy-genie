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

await run("late allergy revokes approval across MCP and chat", async (s) => {
  await s.tool("add_to_cart", { dish_id: "D2114" });
  await s.tool("add_to_cart", { dish_id: "D2107" });
  const old = await s.tool("preview_order");
  const update = await s.turn("I'm allergic to gluten");
  assert.deepEqual(update.cart.hold?.dish_ids, ["D2107"]);
  assert.equal(signature(update.cart), signature(old));
  const m = await connect(s.token, base);
  try {
    const denied = async (name: string, args: Record<string, unknown> = {}) => {
      const res = await m.callTool({ name, arguments: args });
      assert.equal(res.isError, true, name + " should fail");
    };
    const again = await m.callTool({ name: "view_cart", arguments: {} });
    assert.deepEqual((again.structuredContent as any)?.hold, update.cart.hold);
    await denied("preview_order");
    await denied("place_order", { confirmation_id: old.confirmation_id });
    await denied("add_to_cart", { dish_id: "D2114" });
    assert(!(await s.turn("review")).preview);
    assert(!(await s.turn("yes")).orders.length);
    const fixed = await s.turn("remove the upma");
    assert(
      !fixed.cart.hold &&
        fixed.cart.lines.length === 1 &&
        fixed.cart.lines[0].id === "D2114",
    );
    assert(fixed.cart.limits.excludes.includes("gluten"));
    await denied("place_order", { confirmation_id: old.confirmation_id });
    assert((await s.turn("review")).preview);
    const done = await s.turn("yes");
    assert.equal(done.orders.length, 1);
    assert.equal(signature(done.orders[0]), signature(fixed.cart));
    assert.deepEqual(auditBasket(done.orders[0], p, p.budget, "gluten"), []);
    assert.deepEqual(done.cart.limits.excludes, []);
  } finally {
    await m.close();
  }
});
for (const request of [
  "wait, I am allergic to dairy",
  "I have a milk intolerance",
  "yes but make it two without dairy",
  "I am allergic to paneer",
  "yes but make it two without sesame",
]) {
  await run(request, async (s) => {
    const first = await s.turn("order paneer under 500");
    assert(first.preview && first.cart.total > 0);
    const next = await s.turn(request);
    assert(next.cart.hold && !next.preview && !next.orders.length);
    assert.equal(signature(first.cart), signature(next.cart));
    if (request.includes("dairy") || request.includes("milk"))
      assert(next.cart.limits.excludes.includes("dairy"));
    else assert.match(next.cart.hold.message, /cannot verify/);
    assert(!(await s.turn("review")).preview);
    assert(!(await s.turn("yes")).orders.length);
  });
}
await run("removing the last dish keeps exclusions until clear", async (s) => {
  await s.turn("order paneer under 500");
  await s.turn("no dairy");
  const empty = await s.turn("remove the paneer");
  assert(!empty.cart.total && empty.cart.retained_limits && !empty.cart.hold);
  const another = await s.turn("order paneer");
  assert(!another.preview && !another.cart.total);
  assert(another.cart.limits.excludes.includes("dairy"));
  const cleared = await s.turn("clear cart");
  assert.deepEqual(cleared.cart.limits.excludes, []);
  assert(
    !cleared.cart.retained_limits && (await s.turn("order paneer")).preview,
  );
});
await run("reduce quantity after a lower budget", async (s) => {
  const first = await s.turn("order two dosas under 1000");
  assert(first.cart.total > 300 && first.preview);
  const small = await s.turn("under 300");
  assert(small.cart.hold && small.cart.limits.cap === 299);
  const corrected = await s.turn("make it one");
  assert(
    corrected.cart.total <= 299 && !corrected.cart.hold && corrected.preview,
  );
  assert.equal(corrected.cart.lines[0].quantity, 1);
});
await run("new ETA invalidates preview", async (s) => {
  await s.tool("add_to_cart", { dish_id: "D2114" });
  assert((await s.turn("review")).preview);
  const change = await s.turn("within 5 minutes");
  assert(change.cart.limits.minutes === 5 && change.cart.hold);
  assert(!(await s.turn("review")).preview);
});
await run("Jain update rejects a non-Jain veg dish", async (s) => {
  await s.tool("add_to_cart", { dish_id: "D2114" });
  const change = await s.turn("I am Jain");
  assert.equal(change.cart.limits.diet, "jain");
  assert.deepEqual(change.cart.hold?.dish_ids, ["D2114"]);
});
await run(
  "a compatible allergy still invalidates the old confirmation",
  async (s) => {
    await s.tool("add_to_cart", { dish_id: "D2114" });
    const old = await s.tool("preview_order");
    const update = await s.turn("no peanuts");
    assert(!update.cart.hold && update.cart.limits.excludes.includes("peanut"));
    const m = await connect(s.token, base);
    try {
      const result = await m.callTool({
        name: "place_order",
        arguments: { confirmation_id: old.confirmation_id },
      });
      assert(result.isError && !(await s.me()).orders.length);
    } finally {
      await m.close();
    }
  },
);
await run(
  "host budget blocks guest changes without losing shares",
  async (s) => {
    const post = async (token: string, path: string, data = {}) =>
      fetch(base + "/api/" + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(data),
      });
    const { code } = await (await post(s.token, "invite")).json();
    const guest = await fresh(p);
    const join = () =>
      post(guest.token, "join", { code, dish_id: "D2114", label: "Riya" });
    assert((await join()).ok);
    const lower = await s.turn("my budget is 100");
    assert(
      lower.cart.hold &&
        lower.cart.shares.some(
          (x: any) => x.label === "Riya" && x.total === 272,
        ),
    );
    const denied = await join();
    assert(!denied.ok && denied.status < 500);
    assert.deepEqual((await s.me()).cart, lower.cart);
  },
);
await run("choice keeps restaurant, one idli and original price", async (s) => {
  await s.turn("two dosas or one idli from Sweet Corner 85 under 600");
  const answer = await s.turn("idli");
  assert(
    answer.choices.length &&
      answer.choices.every(
        (d: any) =>
          d.quantity === 1 && d.restaurant_id === "R085" && d.total < 600,
      ),
  );
  const chosen = await s.turn("option 1");
  assert(
    chosen.preview &&
      chosen.cart.limits.cap === 599 &&
      chosen.cart.lines[0].quantity === 1,
  );
});
await run(
  "new dish inherits budget and avoidance even for alternatives",
  async (s) => {
    await s.turn("find idli under 120 without peanuts");
    const next = await s.turn("what about dosa");
    assert(
      next.choices.length && next.choices.every((d: any) => d.total < 120),
    );
    const choice = await s.turn("option 1");
    assert(
      choice.preview &&
        choice.cart.limits.excludes.includes("peanut") &&
        choice.cart.limits.cap === 119,
    );
    assert.deepEqual(auditBasket(choice.cart, p, 119, "peanut"), []);
  },
);
await run("sort then narrow a two-dish search", async (s) => {
  await s.turn("idli and dosa under 950");
  assert((await s.turn("both")).plans.length);
  const sorted = await s.turn("cheapest");
  assert(
    sorted.plans.length &&
      sorted.plans.every(
        (m: any) => m.total >= sorted.plans[0].total && m.lines.length === 2,
      ),
  );
  const change = await s.turn("only under 500");
  assert(
    !change.plans.length &&
      !change.cart.total &&
      /cheapest combination/.test(change.reply),
  );
});
await run(
  "named edit changes one line, unknown item changes none",
  async (s) => {
    await s.tool("add_to_cart", { dish_id: "D2114" });
    await s.tool("add_to_cart", { dish_id: "D2107" });
    const changed = await s.turn("make the dosa two");
    assert(changed.preview && changed.cart.total === 816);
    const unknown = await s.turn("remove the idli");
    assert.deepEqual(unknown.cart, changed.cart);
    assert(!unknown.preview && unknown.reply.includes("?"));
  },
);
await run("broad diet and allergen request is a search", async (s) => {
  const options = await s.turn("Jain food, gluten free");
  assert(options.choices.length && !options.cart.total && !options.preview);
  assert(
    options.choices.every(
      (x: any) => x.jain_friendly && !x.allergens.includes("gluten"),
    ),
  );
});
const dir = process.env.REPORT_DIR ?? "data/diagnostics";
mkdirSync(dir, { recursive: true });
const passed = results.filter((x) => x.passed).length;
writeFileSync(
  dir + "/updates.json",
  JSON.stringify(
    { revision, passed, attempted: results.length, results },
    null,
    2,
  ) + "\n",
);
console.log("Order changes and checkout safety", passed, "/", results.length);
assert.equal(passed, results.length);
