import assert from "node:assert/strict";
import { connect } from "../src/agent/agent.js";
import { read } from "../src/storage/dataset.js";
const base = process.env.BASE || "http://127.0.0.1:4318";
const request = (path: string, token = "", data?: any, method?: string) =>
  fetch(base + "/api/" + path, {
    method: method || (data ? "POST" : "GET"),
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
const profile = {
  city: "Bengaluru",
  diet: "veg",
  allergens: ["peanut"],
  budget: 300,
};
const fresh = async (p: any = profile) =>
  (await (await request("eval/token", "", p)).json()).token;
const alice = await fresh(),
  bob = await fresh();
assert.notEqual(alice, bob);
assert.equal((await request("me")).status, 401);
assert.equal((await fetch(base + "/mcp", { method: "POST" })).status, 401);
const a = await connect(alice, base),
  b = await connect(bob, base);
const call = async (name: string, args: any = {}, client = a, fail = "") => {
  const r = await client.callTool({ name, arguments: args });
  const txt = (r.content as any)[0].text;
  if (fail) {
    assert(r.isError);
    assert(txt.includes(fail), txt.slice(0, 80));
  } else assert(!r.isError, txt.slice(0, 100));
  return r.structuredContent as any;
};
try {
  const resources = await a.listResources();
  assert(resources.resources.some((x) => x.uri === "ui://twiggy/cart.html"));
  const card = await a.readResource({ uri: "ui://twiggy/cart.html" });
  assert(
    "text" in card.contents[0] &&
      String(card.contents[0].text).includes("Refresh cart"),
  );
  const planner = await request("group-plan", alice, {
    friends: [{ diet: "veg", budget: 500, allergens: ["egg"] }],
  });
  assert(planner.ok);
  const plans = await planner.json();
  assert(
    plans.length &&
      plans.every(
        (x) =>
          x.lines.length === 2 &&
          x.lines[0].restaurant_id === x.lines[1].restaurant_id,
      ),
  );
  const tools = (await a.listTools()).tools;
  assert.equal(tools.length, 8);
  assert(tools.every((t) => t.outputSchema));

  const rs = read("restaurants"),
    ds = read("dishes");
  const pick = (fn: any) =>
    ds.find((d: any) => {
      const r = rs.find((r: any) => r.id === d.restaurant_id);
      return r.city === "Bengaluru" && fn(d, r);
    }).id;
  for (const [dish_id, why] of [
    [
      pick(
        (d, r) =>
          r.is_open && d.veg_type === "veg" && d.allergens.includes("peanut"),
      ),
      "ALLERGEN_CONFLICT",
    ],
    [pick((d, r) => r.is_open && d.veg_type === "nonveg"), "DIET_CONFLICT"],
    [pick((d, r) => !r.is_open), "RESTAURANT_CLOSED"],
  ])
    await call("add_to_cart", { dish_id }, a, why);
  for (const r of rs.filter(
    (x: any) => !x.description.endsWith("cooked fresh."),
  )) {
    const out = await call("get_menu", { restaurant_id: r.id });
    assert(!JSON.stringify(out).includes("description"));
  }
  const results = await call("search_restaurants", {
    min_spice: 4,
    max_price: 299,
    max_eta_minutes: 30,
  });
  assert.equal(results.count, 4);
  const dish_id = "D2114";
  await call("add_to_cart", { dish_id });
  assert.equal((await call("view_cart", {}, b)).total, 0);
  await call("add_to_cart", { dish_id }, a, "BUDGET_EXCEEDED");
  assert.equal((await call("view_cart")).total, 272);
  const old = await call("preview_order");
  await call("add_to_cart", { operation: "set", dish_id, quantity: 1 });
  await call(
    "place_order",
    { confirmation_id: old.confirmation_id },
    a,
    "INVALID_PREVIEW",
  );
  const { confirmation_id } = await call("preview_order");
  await call("add_to_cart", { dish_id }, b);
  await call("place_order", { confirmation_id }, b, "INVALID_PREVIEW");
  const race = await Promise.all([
    a.callTool({ name: "place_order", arguments: { confirmation_id } }),
    a.callTool({ name: "place_order", arguments: { confirmation_id } }),
  ]);
  assert.equal(race.filter((r) => !r.isError).length, 1);
  const { order_id } = race.find((x) => !x.isError)!.structuredContent as any;
  await call("track_order", { order_id }, b, "ORDER_NOT_FOUND");
  await call("cancel_order", { order_id }, b, "ORDER_NOT_FOUND");
  assert.equal((await call("cancel_order", { order_id })).status, "CANCELLED");
  assert.equal((await call("track_order", { order_id })).status, "CANCELLED");
  const code = (await (await request("invite", alice, {})).json()).code;
  assert((await request("join", bob, { code, dish_id })).ok);
  assert.equal((await call("view_cart")).total, 272);
  await request("invite", alice, undefined, "DELETE");
  assert.equal((await request("join", bob, { code, dish_id })).status, 403);
  await call("add_to_cart", { operation: "clear" });
  assert((await request("profile", alice, { ...profile, budget: 3000 })).ok);
  await call("add_to_cart", { dish_id, quantity: 8 });
  const p = await call("preview_order");
  const args = { confirmation_id: p.confirmation_id };
  const challenge = await call("place_order", args);
  assert.equal(challenge.status, "SECOND_APPROVAL_REQUIRED");
  await call("place_order", args, a, "SECOND_APPROVAL_REQUIRED");
  assert.equal(
    (
      await call("place_order", {
        ...args,
        second_confirmation_id: challenge.second_confirmation_id,
      })
    ).status,
    "PLACED",
  );
  const chatToken = await fresh();
  async function say(message: string) {
    return (await (await request("chat", chatToken, { message })).text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .map((x) => x.text || "")
      .join("");
  }
  assert.match(await say("yes"), /review/);
  assert.match(
    await say("order something spicy under 300 in 30 minutes, no peanuts"),
    /confirm/,
  );
  assert.match(await say("make it two"), /budget/);
  assert.match(await say("yes"), /review/);
  assert.equal(
    (await (await request("me", chatToken)).json()).orders.length,
    0,
  );
  assert.match(await say("review"), /confirm/);
  assert.match(await say("haan"), /placed/);
  assert.match(await say("track order"), /PLACED|ACCEPTED/);

  const addOriginal = async () =>
    request("tools/add_to_cart", chatToken, {
      dish_id: "D2114",
      operation: "set",
      quantity: 1,
    });
  await addOriginal();
  const before = (await (await request("me", chatToken)).json()).cart;
  assert.match(await say("less spicy"), /Replace/);
  assert.deepEqual(
    (await (await request("me", chatToken)).json()).cart,
    before,
  );
  await addOriginal();
  assert.match(await say("swap 1"), /Cart changed/);
  assert.match(await say("kam teekha"), /Replace/);
  assert.match(await say("yes"), /No changes/);
  assert.match(await say("less spicy"), /Replace/);
  assert.match(await say("swap 1"), /confirm/);
  const after = await (await request("me", chatToken)).json();
  assert.equal(after.orders.length, 1);
  assert(after.cart.lines[0].spice_level < before.lines[0].spice_level);
  assert(!after.cart.lines[0].allergens.includes("peanut"));
  assert(after.cart.total <= 300);
  console.log(
    "PASS: milder swaps, no mutation on suggestion, stale selection rejection, explicit choice",
  );
  const user = {
    ...profile,
    email: crypto.randomUUID() + "@example.com",
    password: crypto.randomUUID(),
  };
  assert((await request("signup", "", user)).ok);
  const login = await request("login", "", user);
  assert(login.ok);
  const tok = (await login.json()).token;
  assert((await request("logout", tok, {})).ok);
  assert.equal((await request("me", tok)).status, 401);
  console.log(
    "PASS: MCP schemas, filters, auth, ownership, safety, replay, concurrent placement, cancellation, guest invites, two approvals and logout",
  );
} finally {
  await a.close();
  await b.close();
}
