import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel:
    process.env.BROWSER === "chromium"
      ? undefined
      : process.env.BROWSER || "msedge",
});
try {
  for (const width of [1280, 390]) {
    const p = await b.newPage({ viewport: { width, height: 830 } });
    p.setDefaultTimeout(process.env.BASE?.startsWith("https:") ? 35000 : 12000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(process.env.BASE || "http://127.0.0.1:4317");
    const tap = async (text) =>
      p.getByRole("button", { name: text, exact: true }).click();
    await tap("Try the demo");
    if (width === 1280) {
      await tap("Eval");
      await p.getByText(/\d+\/40 passed/).waitFor();
      if (process.env.BASE?.includes(".up.railway.app"))
        await p
          .getByText("Recorded evaluation · Railway · Singapore")
          .waitFor();
      await p.locator(".panel .row button").first().click();
      await tap("Suggest a meal for today’s weather");
      await p
        .getByText(/Explore|Weather unavailable/)
        .waitFor({ timeout: 8500 });
      console.log(await p.getByText(/Explore|Weather unavailable/).innerText());
    }
    await tap("Spicy under ₹300");
    await p
      .getByText(/tool calls? · AI details/)
      .first()
      .waitFor();
    await p.locator(".dish button").first().click();
    await p.getByText("Yes, confirm").waitFor();

    if (width === 1280) {
      const input = p.getByLabel("Message Genie");
      await p.waitForSelector("button[aria-label=Send]:enabled");
      await input.fill("less spicy");
      await input.press("Enter");
      await p
        .getByRole("button", { name: "Swap", exact: true })
        .first()
        .click();
      await p.getByText("Yes, confirm").waitFor();
    }
    await tap("Yes, confirm");
    await p.getByText(/placed. Watch/).waitFor();
    if (width < 800) await p.locator(".mobile").click();
    await tap("Cancel order");
    await p.getByText("CANCELLED", { exact: true }).waitFor();
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    console.log(width, "checkout + cancel passed");
    await p.reload();
    await tap("Meal for two");
    const ready = () => p.waitForSelector("button[aria-label=Send]:enabled");
    const type = async (message) => {
      await ready();
      await p.getByLabel("Message Genie").fill(message);
      await tap("Send");
    };
    await p.getByText(/Two restaurants need/).waitFor();
    await ready();
    const plan = p.locator(".meal-plan").first();
    assert.match(await plan.innerText(), /Lowest price/);
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    await tap("Review plan 1");
    await p
      .getByText(/Combined ₹/)
      .first()
      .waitFor();
    await tap("Yes, confirm");
    await tap("Review dessert");
    await tap("Yes, confirm");
    await p.getByText(/placed. Watch/).waitFor();
    await type("dosa within 10 minutes");
    const breakdown = p.locator(".breakdown").last();
    await breakdown.locator("summary").click();
    await breakdown.getByText("Delivery time").waitFor();
    await p.getByRole("button", { name: /Allow [0-9]+ minutes/ }).click();
    await p.locator("article").last().locator(".dish").first().waitFor();
    await ready();
    await type("Jain pizza under ₹150");
    await p.getByText(/No local listing/).waitFor();
    await tap("No");
    await p.getByText(/Selection dismissed/).waitFor();
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(
      width,
      "meal comparison, two checkouts, filter trace, ETA change and decline passed",
    );
    await p.close();
  }
} finally {
  await b.close();
}
