import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const restart = process.argv.includes("--restart");
if (restart)
  assert(process.env.DATABASE_URL, "Use an isolated PostgreSQL DATABASE_URL");
if (!restart)
  assert(process.env.BASE, "Set BASE to your running Twiggy origin");
const port = "4322";
const base = restart
  ? "http://127.0.0.1:" + port
  : new URL(process.env.BASE).origin;
const origin = new URL(base);
if (!["127.0.0.1", "localhost"].includes(origin.hostname))
  assert.equal(origin.protocol, "https:");
let child;
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
}
async function ready() {
  if (restart) {
    child = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
      windowsHide: true,
      env: {
        ...process.env,
        PORT: port,
        HOST: "127.0.0.1",
        NODE_ENV: "production",
        OPENAI_API_KEY: "",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    let listening = false;
    child.stdout.on("data", (bytes) => {
      if (bytes.toString().includes("Twiggy listening on " + port))
        listening = true;
    });
    for (let i = 0; i < 200 && child.exitCode === null && !listening; i++)
      await delay(150);
    assert(listening, "Test process failed to start");
  }
  const r = await fetch(base + "/health", {
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(r.status, 200);
  const health = await r.json();
  assert(health.ok);
  assert.equal(health.database, "postgres");
  assert.equal(health.ranking, "MiniLM");
  assert.equal(health.cities.length, 6);
  if (process.env.REQUIRE_OPENAI === "1") assert(health.cloud);
  return health;
}
let token;
async function api(path, data) {
  const r = await fetch(base + "/api/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(35000),
  });
  assert.equal(r.status, 200, path + " HTTP " + r.status);
  return r;
}
const json = async (path, data) => (await api(path, data)).json();
const chat = async (message) =>
  (await (await api("chat", { message })).text())
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));
const polling = origin.hostname.endsWith(".trycloudflare.com");
async function event() {
  if (polling) {
    const { cart, orders, freshness } = await json("me");
    return { cart, orders, freshness };
  }
  const response = await api("events");
  assert.match(response.headers.get("content-type"), /^text\/event-stream/);
  const reader = response.body.getReader();
  let buf = "";
  try {
    while (!buf.includes("\n\n")) {
      const { done, value } = await reader.read();
      assert(!done, "Stream closed before the first event");
      buf += new TextDecoder().decode(value);
    }
    return JSON.parse(buf.split("\n\n")[0].replace(/^data: /, ""));
  } finally {
    await reader.cancel();
  }
}
try {
  const health = await ready();
  token = (
    await json("eval/token", {
      city: "Bengaluru",
      budget: 500,
      allergens: ["peanut"],
      diet: "veg",
    })
  ).token;
  const search = await chat("I would like masala dosa under 500 rupees");
  // Intent classification now precedes dish focus. Verify each stage by
  // name so an extra trace event cannot be mistaken for a failed model.
  const modelEvents = search.filter((x) => x.inference);
  assert(modelEvents.every((x) => x.ok), "A model stage fell back");
  const evidence = modelEvents.find((x) =>
    health.cloud ? x.usage?.inputTokens > 0 : x.inference === "FLAN-T5",
  );
  assert(evidence?.ok, "Missing successful dish inference");
  if (health.cloud) assert(evidence.usage?.inputTokens > 0);
  else {
    assert(modelEvents.some((x) => x.inference === "MiniLM intent"));
    assert(modelEvents.some((x) => x.inference === "MiniLM ranking"));
    const plan = search.find((x) => x.intent?.action)?.intent;
    assert(plan && plan.quantity === 1 && plan.cap === 499);
    assert.equal(evidence.inference, "FLAN-T5");
    assert(evidence.focus?.includes("dosa"));
  }
  const dish = search.find((x) => x.dishes)?.dishes[0];
  assert(dish && typeof dish.similarity === "number");
  console.log(
    "PASS model inference and embedding ranking",
    evidence.inference,
    evidence.ms + "ms",
    evidence.focus || "",
  );
  assert((await chat("option 1")).some((x) => x.preview));
  assert.equal((await json("me")).orders.length, 0);
  await chat("yes");
  const receipt = (await json("me")).orders[0];
  assert.equal(receipt.lines[0].id, dish.id);
  const cancelled = await json("tools/cancel_order", {
    order_id: receipt.order_id,
  });
  assert.equal(cancelled.status, "CANCELLED");
  await json("tools/add_to_cart", { dish_id: dish.id, quantity: 1 });
  assert((await chat("review")).some((x) => x.preview));
  const before = await event();
  assert.equal(before.cart.lines[0].id, dish.id);
  assert.equal(before.orders[0].status, "CANCELLED");
  assert.match(before.freshness, /^\d+-first$/, "Missing active chat preview");
  if (restart) {
    await stop();
    await ready();
    const reply = (await chat("yes")).map((e) => e.text).join("");
    assert.match(reply, /review/i);
  }
  const after = await event();
  // Only a reconnect can retain chat consent. Restarting must retire it.
  assert.deepEqual(after, restart ? { ...before, freshness: null } : before);
  const me = await json("me");
  assert.equal(me.freshness, after.freshness);
  assert.equal(me.orders.length, 1);
  assert.equal(me.orders[0].order_id, receipt.order_id);
  assert.equal(me.profile.diet, "veg");
  console.log(
    "PASS approval, cancellation, cart, session and " +
      (polling ? "tracking via polling" : "event reconnect") +
      (restart
        ? " across a server restart with fresh chat consent required"
        : ""),
  );
} finally {
  try {
    if (token) await json("logout", {});
  } finally {
    await stop();
  }
}
