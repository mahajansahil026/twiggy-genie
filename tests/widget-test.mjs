import { chromium } from "playwright";
import { build } from "esbuild";
import { connect } from "../src/agent/agent.ts";
process.env.BASE ||= "http://127.0.0.1:4317";
const { base, fresh } = await import("./eval-client.ts");
import assert from "node:assert/strict";
const session = await fresh({
  diet: "veg",
  allergens: [],
  budget: 500,
  city: "Bengaluru",
});
const mcp = await connect(session.token, base);
const b = await chromium.launch({
  channel:
    process.env.BROWSER === "chromium"
      ? undefined
      : process.env.BROWSER || "msedge",
});
try {
  const page = await b.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 100)));
  let interrupt = false;
  await page.exposeFunction("viewCart", async () => {
    if (interrupt) {
      interrupt = false;
      throw Error("Synthetic transport interruption");
    }
    return mcp.callTool({ name: "view_cart", arguments: {} });
  });
  const tool = (await mcp.listTools()).tools.find(
    (t) => t.name === "view_cart",
  );
  const card = (await mcp.readResource({ uri: tool._meta.ui.resourceUri }))
    .contents[0].text;
  const js = await build({
    stdin: {
      contents:
        "import {AppBridge, PostMessageTransport} from '@modelcontextprotocol/ext-apps/app-bridge'; window.host={AppBridge,PostMessageTransport};",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    platform: "browser",
  });
  await page.route("https://qa.invalid/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto("https://qa.invalid/");
  await page.setContent('<iframe id="card" sandbox="allow-scripts"></iframe>');
  await page.addScriptTag({ content: js.outputFiles[0].text });
  await page.evaluate(async (html) => {
    const { AppBridge, PostMessageTransport } = window.host;
    const frame = document.querySelector("iframe");
    const bridge = new AppBridge(
      null,
      { name: "Cart QA", version: "1.0.0" },
      { serverTools: {}, logging: {} },
    );
    bridge.oncalltool = async ({ name }) => {
      if (name !== "view_cart") throw Error("Unexpected tool");
      return window.viewCart();
    };
    bridge.oninitialized = async () => {
      await bridge.sendToolInput({ arguments: {} });
      await bridge.sendToolResult(await window.viewCart());
    };
    await bridge.connect(
      new PostMessageTransport(frame.contentWindow, frame.contentWindow),
    );
    frame.srcdoc = html;
  }, card);
  const f = page.frameLocator("#card");
  await f.getByText("Your cart is empty").waitFor();
  const res = await mcp.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D2114", max_price: 299, allergens: ["peanut"] },
  });
  assert(!res.isError);
  interrupt = true;
  await f.getByText("Refresh cart").click();
  await f.getByText(/Cart unavailable.*try again/).waitFor();
  await f.getByText("Refresh cart").click();
  await f.getByText(/1 × Mysore Masala Dosa/).waitFor();
  const total = await f.locator("strong").innerText();
  assert.match(total, /₹272/);
  await f.getByText(/₹27 left of ₹299 · veg · no peanut/).waitFor();
  const update = await mcp.callTool({
    name: "add_to_cart",
    arguments: { operation: "restrict", max_price: 200 },
  });
  assert(!update.isError);
  await f.getByText("Refresh cart").click();
  await f
    .getByRole("alert")
    .filter({ hasText: /Checkout paused.*₹72/ })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS official MCP Apps bridge, rendered empty state and live authenticated refresh and cart hold",
    total,
  );
} finally {
  await mcp.close();
  await b.close();
  await fetch(base + "/api/logout", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.token },
  });
}
