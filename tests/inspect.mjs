import { execFileSync } from "node:child_process";
import { writeFileSync, unlinkSync, mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://127.0.0.1:4318";
const created = await fetch(base + "/api/eval/token", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    diet: "veg",
    city: "Bengaluru",
    budget: 500,
    allergens: ["peanut"],
  }),
});
assert.equal(created.status, 200);
const { token } = await created.json();
const headers = { Authorization: "Bearer " + token };
const dir = mkdtempSync(join(tmpdir(), "twiggy-inspector-"));
const config = join(dir, "test.json");
let step = "discovery";
try {
  writeFileSync(
    config,
    JSON.stringify({
      mcpServers: { twiggy: { type: "http", url: base + "/mcp", headers } },
    }),
    { mode: 0o600 },
  );
  const invoke = (...args) => {
    const out = execFileSync(
      process.execPath,
      [
        "data/inspector/node_modules/@modelcontextprotocol/inspector/clients/launcher/build/index.js",
        "--cli",
        "--config",
        config,
        "--server",
        "twiggy",
        "--method",
        ...args,
      ],
      { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] },
    );
    return JSON.parse(out);
  };
  const listing = invoke("tools/list");
  const names = (listing.tools || listing).map((t) => t.name).sort();
  assert.deepEqual(names, [
    "add_to_cart",
    "cancel_order",
    "get_menu",
    "place_order",
    "preview_order",
    "search_restaurants",
    "track_order",
    "view_cart",
  ]);
  const result = invoke("tools/call", "--tool-name", "view_cart");
  assert(!result.isError);
  const cart = result.structuredContent ?? JSON.parse(result.content[0].text);
  assert.equal(cart.lines.length, 0);
  assert.equal(cart.total, 0);
  console.log("PASS Inspector CLI • eight tools and empty authenticated cart");
  if (process.argv.includes("--journey")) {
    const call = (name, args = {}) => {
      step = name;
      const v = invoke(
        "tools/call",
        "--tool-name",
        name,
        "--tool-args-json",
        JSON.stringify(args),
      );
      assert(!v.isError);
      return v.structuredContent ?? JSON.parse(v.content[0].text);
    };
    const limits = {
      query: "dosa",
      max_price: 299,
      max_eta_minutes: 30,
      allergens: ["peanut"],
    };
    const matches = call("search_restaurants", limits);
    const dish = matches.dishes[0];
    assert(
      dish.price < 300 &&
        dish.eta <= 30 &&
        dish.veg_type === "veg" &&
        !dish.allergens.includes("peanut"),
    );
    const menu = call("get_menu", {
      ...limits,
      restaurant_id: dish.restaurant_id,
    });
    assert(menu.dishes.some((d) => d.id === dish.id));
    call("add_to_cart", {
      ...limits,
      dish_id: dish.id,
      expected_version: matches.version,
    });
    assert.equal(call("view_cart").lines[0].id, dish.id);
    const quote = call("preview_order");
    assert(quote.confirmation_id && quote.total === dish.price);
    // Scripted approval by the synthetic test customer after checking the preview.
    const receipt = call("place_order", {
      confirmation_id: quote.confirmation_id,
    });
    assert.equal(receipt.total, quote.total);
    const id = { order_id: receipt.order_id };
    assert.equal(call("track_order", id).status, "PLACED");
    assert.equal(call("cancel_order", id).status, "CANCELLED");
    assert.equal(call("view_cart").total, 0);
    console.log(
      "PASS Inspector CLI • searched, checked menu, added, reviewed, placed, tracked and cancelled",
      dish.name,
      quote.total,
    );
  }
} catch (e) {
  // Never print raw child commands or response payloads.
  console.error("Inspector failed during", step, e.status ?? e.name);
  process.exitCode = 1;
} finally {
  await fetch(base + "/api/logout", { method: "POST", headers }).catch(
    () => {},
  );
  unlinkSync(config);
  rmdirSync(dir);
}
