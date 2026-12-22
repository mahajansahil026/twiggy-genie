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
    const context = await b.newContext({ viewport: { width, height: 830 } });
    const p = await context.newPage();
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
    await type("order dosa or pizza under ₹500");
    await p.getByText(/Which would you prefer/).waitFor();
    await tap("dosa");
    await p.locator("article").last().locator(".dish button").first().click();
    await p.getByText("Yes, confirm").waitFor();
    await ready();
    if (width < 800) await p.locator(".mobile").click();
    await p.getByRole("button", { name: /^Remove .*Dosa/i }).click();
    await p.getByText("Item removed.").waitFor();
    await ready();
    assert.equal(await p.getByText("Yes, confirm").count(), 0);
    if (width < 800) await p.locator(".mobile").click();
    await p.getByText("Your cart is empty", { exact: true }).waitFor();
    if (width === 1280) {
      // Simulate a dropped response immediately after a preview event.
      await p.route(
        "**/api/chat",
        (r) =>
          r.fulfill({
            contentType: "application/x-ndjson",
            body: JSON.stringify({ preview: true }) + "\n",
          }),
        { times: 1 },
      );
      await type("review");
      await p.getByText(/couldn’t verify the result/).waitFor();
      assert.equal(await p.getByText("Yes, confirm").count(), 0);
      await type("view cart");
      await p
        .locator("article")
        .last()
        .getByText(/Your cart is empty/)
        .waitFor();
      await type("order dosa under 500");
      await p.getByText("Yes, confirm").waitFor();
      const second = await context.newPage();
      await second.goto(p.url());
      await second.getByRole("button", { name: "Clear cart" }).click();
      await second.getByText("Cart cleared.").waitFor();
      await second.close();
      await p.bringToFront();
      await p.getByText(/This preview is no longer current/).waitFor();
      assert.equal(await p.getByText("Yes, confirm").count(), 0);
      await p.getByText("Your cart is empty", { exact: true }).last().waitFor();
      console.log("PASS interrupted chat and stale preview in a second tab");
      // Simulate browser speech events without opening a real microphone.
      await p.evaluate(() => {
        window.SpeechRecognition = class {
          start() {
            this.onresult({ results: [[{ transcript: "view cart" }]] });
          }
        };
        window.speechSynthesis.speak = (utterance) => {
          window.spokenText = utterance.text;
        };
      });
      await p.getByTitle("Voice input").click();
      assert.equal(
        await p.getByLabel("Message Genie").inputValue(),
        "view cart",
      );
      await p.getByTitle("Read replies").click();
      await tap("Send");
      await p.waitForFunction(() =>
        window.spokenText?.includes("Your cart is empty"),
      );
      console.log("PASS simulated speech input and readback");
    }
    console.log(width, "clarification and removal passed");
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(
      width,
      "meal comparison, two checkouts, filter trace, ETA change and decline passed",
    );
    await context.close();
  }
  const p = await b.newPage();
  const email = crypto.randomUUID() + "@example.invalid";
  const password = crypto.randomUUID();
  await p.goto(process.env.BASE || "http://127.0.0.1:4317");
  for (const label of ["Create account", "Sign in"]) {
    await p.getByRole("button", { name: label, exact: true }).click();
    const form = p.locator("form.form");
    await form.getByLabel("Email").fill(email);
    await form.getByLabel("Password").fill(password);
    if (label === "Create account") {
      await form.getByLabel("City").selectOption("Mumbai");
      await form.getByLabel("peanut").check();
      await form.getByLabel("Budget").fill("420");
    }
    await form.getByRole("button", { name: label, exact: true }).click();
    await p.getByRole("button", { name: "Mumbai" }).click();
    assert.equal(await form.getByLabel("Budget").inputValue(), "420");
    assert(await form.getByLabel("peanut").isChecked());
    await form.getByRole("button", { name: "Log out" }).click();
    await p.getByText("Try the demo").waitFor();
  }
  await p.close();
  console.log("Registration, saved profile, logout and new login passed");
} finally {
  await b.close();
}
