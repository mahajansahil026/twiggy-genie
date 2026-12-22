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
} catch (e) {
  console.error(
    String(e.stderr || e.message)
      .replaceAll(token, "[redacted]")
      .slice(0, 320),
  );
  process.exitCode = 1;
} finally {
  await fetch(base + "/api/logout", { method: "POST", headers }).catch(
    () => {},
  );
  unlinkSync(config);
  rmdirSync(dir);
}
