import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const file = fileURLToPath(new URL("../src/desktop-bridge.mjs", import.meta.url));
const user = new Client({ name: "external-desktop-test", version: "1.0.0" });
const base = process.env.BASE || "http://127.0.0.1:4318";
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [file],
  env: { TWIGGY_ORIGIN: base },
});
const call = async (name, args = {}) => {
  const res = await user.callTool({ name, arguments: args });
  assert(!res.isError, name + " failed");
  return res.structuredContent;
};
try {
  await user.connect(transport);
  const listed = await user.listTools();
  assert.equal(listed.tools.length, 8);
  const limits = {
    query: "dosa",
    max_price: 299,
    max_eta_minutes: 30,
    allergens: ["peanut"],
  };
  const found = await call("search_restaurants", limits);
  const dish = found.dishes[0];
  assert(
    dish.price < 300 &&
      dish.eta <= 30 &&
      dish.veg_type === "veg" &&
      !dish.allergens.includes("peanut"),
  );
  const menu = await call("get_menu", {
    restaurant_id: dish.restaurant_id,
    ...limits,
  });
  assert(menu.dishes.some((d) => d.id === dish.id));
  await call("add_to_cart", {
    ...limits,
    dish_id: dish.id,
    expected_version: found.version,
  });
  const cart = await call("view_cart");
  assert.equal(cart.lines[0].id, dish.id);
  const quote = await call("preview_order");
  assert.equal(quote.total, dish.price);
  assert(
    (
      await user.callTool({
        name: "place_order",
        arguments: { confirmation_id: "invalid" },
      })
    ).isError,
  );
  console.log(
    "Preview checked",
    dish.name,
    quote.total,
    quote.eta,
    "min. Invalid confirmation rejected.",
  );
  // Synthetic customer's next turn explicitly approves the verified simulated quote.
  const receipt = await call("place_order", {
    confirmation_id: quote.confirmation_id,
  });
  assert.equal(receipt.total, quote.total);
  const id = { order_id: receipt.order_id };
  const state = await call("track_order", id);
  assert.equal(state.status, "PLACED");
  assert.equal((await call("cancel_order", id)).status, "CANCELLED");
  assert.equal((await call("view_cart")).total, 0);
  console.log(
    "PASS stdio desktop bridge → remote MCP, eight tools, preview, simulated approval, receipt, tracking and cancellation",
  );
} finally {
  await user.close();
}
