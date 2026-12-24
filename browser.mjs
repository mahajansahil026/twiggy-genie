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
    const page = await p.goto(process.env.BASE || "http://127.0.0.1:4317");
    assert.equal(page.headers()["cache-control"], "no-store");
    const script = await p
      .locator('script[src*="/assets/"]')
      .first()
      .getAttribute("src");
    const asset = await context.request.get(new URL(script, p.url()).href);
    assert.match(asset.headers()["cache-control"], /immutable/);
    const guarded = await context.request.get(new URL("/api/me", p.url()).href);
    assert.equal(guarded.status(), 401);
    assert.equal(guarded.headers()["cache-control"], "no-store");
    const tap = async (text) =>
      p.getByRole("button", { name: text, exact: true }).click();
    await tap("Try the demo");
    if (width === 1280) {
      await tap("Eval");
      await p.getByText(/\d+\/40 passed/).waitFor();
      await tap("Experiments");
      const languages = p.getByRole("region", { name: "Phase 8 results" });
      await languages.getByText("200/200", { exact: true }).waitFor();
      await languages.getByText(/47\/57 classified correctly/).waitFor();
      await tap("Results");
      await p.getByText("Why five requests stayed incomplete").waitFor();
      await p.getByText(/Case 5 · Pune · 0 of 500 matching/).click();
      await p.getByText(/Hyderabad.*Paneer Biryani.*two approvals/).waitFor();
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
    await p.locator(".dish > button").first().click();
    await p.getByText("Yes, confirm").waitFor();
    const limits = p.locator(".cart-limits");
    await limits.waitFor({ state: "attached" });
    assert.match(await limits.textContent(), /₹299.*within 30 min.*no peanut/);
    const spent = await p
      .getByLabel("Order budget used")
      .evaluate((el) => [el.max, el.value]);
    assert.equal(spent[0], 299);
    assert(spent[1] > 0 && spent[1] <= spent[0]);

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
    await p.locator("article").last().locator(".dish > button").first().click();
    await p.getByText("Yes, confirm").waitFor();
    await ready();
    if (width < 800) await p.locator(".mobile").click();
    await p.getByRole("button", { name: /^Remove .*Dosa/i }).click();
    await p.getByText("Item removed.").waitFor();
    await ready();
    assert.equal(await p.getByText("Yes, confirm").count(), 0);
    if (width < 800) {
      // Unlike the desktop flow below, mobile has no second tab to clear
      // the retained ETA before the next independent scenario.
      if (!(await p.locator("aside.shown").count()))
        await p.locator(".mobile").click();
      await p.getByText(/Limits kept for your next dish.*min/).waitFor();
      await tap("Reset order limits");
      await p.getByText("Cart cleared.", { exact: true }).waitFor();
      if (!(await p.locator("aside.shown").count()))
        await p.locator(".mobile").click();
    }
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
    if (width < 800 && (await p.locator("aside.shown").count()))
      await p.locator(".mobile").click();
    // A failed replacement must not leave an actionable button. A successful
    // one must keep its stricter cap even when the profile allows more.
    await type("order spicy dosa under 600");
    await p.getByText("Yes, confirm").waitFor();
    await type("swap for something less spicy under 100");
    await p.getByText(/No eligible milder choice/).waitFor();
    await ready();
    assert.equal(
      await p
        .getByRole("button", { name: "Swap", exact: true })
        .and(p.locator(":enabled"))
        .count(),
      0,
    );
    await type("less spicy under 300 without peanuts within 23 minutes");
    await p
      .getByRole("button", { name: "Swap", exact: true })
      .and(p.locator(":enabled"))
      .first()
      .click();
    await p.getByText("Yes, confirm").waitFor();
    await ready();
    assert.match(await limits.textContent(), /299.*23 min.*peanut/);
    await type("make it two");
    await p.getByText(/That exceeds your budget.*fewer portions/).waitFor();
    await ready();
    assert.equal(await p.getByText("Yes, confirm").count(), 0);
    assert.equal(
      await p.getByLabel("Order budget used").evaluate((el) => el.value),
      272,
    );
    console.log(
      width,
      "swap limit, unchanged basket and approval reset passed",
    );
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(
      width,
      "meal comparison, two checkouts, filter trace, ETA change and decline passed",
    );
    await context.close();
  }
  // Fresh browser session, no saved cart or assumptions about prior results.
  const language = await b.newPage({ viewport: { width: 390, height: 840 } });
  await language.goto(process.env.BASE || "http://127.0.0.1:4317");
  const clickAction = async (name) =>
    language.getByRole("button", { name, exact: true }).click();
  const ask = async (text) => {
    await language.waitForSelector("button[aria-label=Send]:enabled");
    await language.getByLabel("Message Genie").fill(text);
    await clickAction("Send");
  };
  await clickAction("Try the demo");
  await ask("I am craving steamed rice cakes with lentil soup");
  await language.getByText(/Did you mean idli sambar/).waitFor();
  assert.equal(await language.getByText("Yes, confirm").count(), 0);
  await clickAction("idli sambar");
  await language.locator("article").last().locator(".dish").first().waitFor();
  await ask("one idli and one dosa under 500");
  await clickAction("Both together");
  await language.getByText(/cheapest combination|couldn't find both/).waitFor();
  assert.equal(await language.getByText("Yes, confirm").count(), 0);
  await clickAction("No");
  await language.close();
  console.log(
    "PASS mobile food description, confirmed interpretation and blocked over-budget pair",
  );
  const guard = await b.newPage({ viewport: { width: 1280, height: 870 } });
  await guard.goto(process.env.BASE || "http://127.0.0.1:4317");
  const tapGuard = async (name) =>
    guard.getByRole("button", { name, exact: true }).click();
  const chatGuard = async (text) => {
    await guard.waitForSelector("button[aria-label=Send]:enabled");
    await guard.getByLabel("Message Genie").fill(text);
    await tapGuard("Send");
  };
  await tapGuard("Try the demo");
  await chatGuard("order paneer under 500");
  await guard.getByText("Yes, confirm").waitFor();
  const explanation = guard.locator(".parsed-intent").last();
  assert.match(
    await explanation.textContent(),
    /Order request.*1 portion.*499/,
  );
  await chatGuard("Hang on, no dairy for me");
  await guard.locator(".checkout-hold").waitFor();
  await guard.reload();
  await guard.locator(".checkout-hold").waitFor();
  assert(
    await guard.getByRole("button", { name: /Review order/ }).isDisabled(),
  );
  assert.equal(await guard.getByText("Yes, confirm").count(), 0);
  await tapGuard("Remove from cart");
  await guard.getByText("Item removed.", { exact: true }).waitFor();
  await guard.getByText(/Limits kept for your next dish.*no dairy/).waitFor();
  await tapGuard("Reset order limits");
  await guard.getByText("Cart cleared.", { exact: true }).waitFor();
  // A fresh declaration has to survive a reload before any cart line exists.
  await chatGuard("I'm allergic to milk");
  await guard.getByText(/Limits kept for your next dish.*no dairy/).waitFor();
  await guard.reload();
  await guard.getByText(/Limits kept for your next dish.*no dairy/).waitFor();
  await chatGuard("order paneer");
  await guard
    .locator("article")
    .last()
    .getByText(/alternatives/i)
    .first()
    .waitFor();
  assert.equal(await guard.getByText("Yes, confirm").count(), 0);
  await tapGuard("Reset order limits");
  await guard.getByText("Cart cleared.", { exact: true }).last().waitFor();
  await chatGuard("order paneer under 500");
  await guard.getByText("Yes, confirm").waitFor();
  await chatGuard("yes?");
  await guard.getByText(/That sounded like a question/).waitFor();
  assert.equal(await guard.getByText("Yes, confirm").count(), 0);
  await chatGuard("I am dairy intolerant");
  await tapGuard("Find a replacement");
  const option = guard
    .locator("article")
    .last()
    .getByRole("button", { name: "Swap", exact: true })
    .first();
  await option.waitFor();
  assert(
    await guard.getByRole("button", { name: /Review order/ }).isDisabled(),
  );
  await option.click();
  await guard.getByText("Yes, confirm").waitFor();
  assert.equal(await guard.locator(".checkout-hold").count(), 0);
  assert.match(await guard.locator(".cart-limits").innerText(), /no dairy/);
  assert(await guard.getByRole("button", { name: /Review order/ }).isEnabled());
  console.log(
    "PASS pre-cart exclusion after reload, uncertain reply and validated replacement",
  );
  await tapGuard("Eval");
  await tapGuard("Activity");
  await guard.getByText("Session activity", { exact: true }).waitFor();
  await guard.locator(".trace-list details").first().waitFor();
  await tapGuard("Clear session activity");
  await guard.getByText(/Ask Genie for a dish to see/).waitFor();
  await tapGuard("Refresh");
  assert.equal(await guard.locator(".trace-list details").count(), 0);
  console.log("PASS session activity, clear and refresh");
  await guard.close();
  console.log(
    "PASS checkout hold survives reload, removal keeps restrictions until explicit reset",
  );
  const host = await b.newPage({ viewport: { width: 1280, height: 860 } });
  const guest = await b.newPage({ viewport: { width: 390, height: 850 } });
  const tap = (page, name) =>
    page.getByRole("button", { name, exact: true }).click();
  const ready = (page) =>
    page.waitForSelector("button[aria-label=Send]:enabled");
  await host.goto(process.env.BASE || "http://127.0.0.1:4317");
  await tap(host, "How it works");
  await host.getByRole("dialog").waitFor();
  await host.keyboard.press("Escape");
  await tap(host, "Try the demo");
  await host.getByTitle("Group order").click();
  const planner = host.getByText("Find one restaurant for everyone", {
    exact: true,
  });
  await planner.click();
  await tap(host, "Compare");
  const cards = host.getByRole("region", { name: "Shared meal comparisons" });
  await cards
    .getByText(/Lowest cost/)
    .first()
    .waitFor();
  assert.match(await cards.innerText(), /Highest rated/);
  await planner.click();
  await tap(host, "Create invite");
  const invite = await host.getByLabel("Invite URL").inputValue();
  await tap(host, "Close dialog");
  await guest.goto(invite);
  await tap(guest, "Try the demo");
  await guest.getByLabel("Guest name").fill("Riya");
  await tap(guest, "Spicy under ₹300");
  await guest.locator(".dish > button").first().click();
  await guest.getByText(/Added to the host/).waitFor();
  await host.getByText("Riya", { exact: true }).waitFor();
  await host.getByRole("button", { name: /Review order/ }).click();
  await host.getByText("Review locked").waitFor();
  await guest.locator(".dish > button").first().click();
  await guest.getByText(/host is reviewing/).waitFor();
  await tap(host, "Reopen guest edits");
  await host.getByText(/no longer current/).waitFor();
  await tap(host, "Clear cart");
  await host.getByText("Cart cleared.").waitFor();
  await ready(host);
  await host.getByLabel("Voice and chat language").selectOption("hi-IN");
  await host.evaluate(() => {
    window.SpeechRecognition = class {
      start() {
        window.micLocale = this.lang;
        this.onresult({ results: [[{ transcript: "दो डोसे" }]] });
      }
    };
  });
  await host.getByTitle("Voice input").click();
  assert.equal(await host.evaluate(() => window.micLocale), "hi-IN");
  await host.getByText(/भेजने से पहले/).waitFor();
  assert.equal(await host.locator("article").count(), 2);
  await host.getByLabel("Message Genie").fill("डोसा ₹५०० तक");
  await tap(host, "Send");
  await tap(host, "Fastest");
  await tap(host, "Compare 1 and 2");
  await host.getByText(/किसे चुनें/).waitFor();
  await host.locator("article").last().locator(".dish > button").first().click();
  await host.getByText(/पुष्टि के लिए/).waitFor();
  await tap(host, "No");
  await ready(host);
  await host.close();
  await guest.close();
  console.log(
    "PASS mobile guest, host review lock, reopening, editable Hindi dictation and price comparison",
  );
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
