import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const b = await chromium.launch({
  channel:
    process.env.BROWSER === "chromium"
      ? undefined
      : process.env.BROWSER || "msedge",
});
const dir = process.env.REPORT_DIR || "data/phase10";
mkdirSync(dir, { recursive: true });
try {
  for (const width of [390, 1280]) {
    const p = await b.newPage({ viewport: { width, height: 850 } });
    p.setDefaultTimeout(30000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const ready = () => p.waitForSelector("button[aria-label=Send]:enabled");
    const type = async (message) => {
      await ready();
      const input = p.getByLabel("Message Genie");
      const response = p.waitForResponse((r) => r.url().endsWith("/api/chat"));
      await input.fill(message);
      await input.press("Enter");
      assert.equal((await response).status(), 200);
      await ready();
    };
    const snap = async (name) => {
      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
      await p.screenshot({ path: dir + "/" + name + "-" + width + ".png" });
    };
    await p.goto(process.env.BASE || "http://127.0.0.1:4318");
    await p.getByRole("button", { name: "Try the demo" }).click();
    await type("Find dosa");
    const fav = p
      .getByRole("button", { name: "Favourite", exact: true })
      .first();
    await fav.click();
    await p.locator('.taste-actions [aria-pressed="true"]').first().waitFor();
    await snap("taste");
    await p.getByTitle("Profile", { exact: true }).click();
    await p.getByText(/Recommendation memory · 1/).click();
    p.once("dialog", (d) => d.accept());
    await p
      .getByRole("button", { name: "Reset recommendation memory" })
      .click();
    await p.getByText(/Recommendation memory · 0/).waitFor();
    await p.keyboard.press("Escape");
    await type("Order dosa");
    await p.getByText("How this order was checked").last().click();
    await p
      .getByText(/Open restaurant, diet/)
      .last()
      .waitFor();
    await snap("verified");
    await type("Could you tell me how much two would cost?");
    const quote = p.getByRole("region", { name: "Price simulation" });
    assert.match(await quote.innerText(), /₹544/);
    await snap("quote");
    await type("I can only spend 250 rupees");
    await p.getByText("Why checkout paused").last().waitFor();
    await p.reload();
    await type("Review");
    await type("yes");
    assert.equal(await p.getByText(/placed. Watch/).count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      width,
      "taste, reset, snapshot, quote and persistent hold",
    );
    await p.close();
  }
} finally {
  await b.close();
}
