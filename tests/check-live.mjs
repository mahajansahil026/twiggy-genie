// Read-only public smoke test. No credentials, signups or orders.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const base = "https://twiggy-genie-production-53b1cfae.up.railway.app";
const read = async (path, expected = 200) => {
  const url = new URL(path, base);
  assert.equal(url.origin, base);
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(r.status, expected, path + " HTTP " + r.status);
  return r;
};
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    const health = await (await read("/health")).json();
    assert(
      health.ok && health.database === "postgres",
      "PostgreSQL unavailable",
    );
    assert.equal(health.cities.length, 6);
    assert.equal(health.mode, "FLAN-T5 + MiniLM");
    assert.match(health.revision || "", /^[0-9a-f]{7,12}$/);
    const home = await (await read("/")).text();
    const script = home.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
    assert(script, "No frontend entry script");
    const js = await read(script);
    assert.match(js.headers.get("content-type") ?? "", /javascript/);
    assert((await js.text()).includes("Try the demo"), "Missing demo entry");
    const report = await (await read("/api/report")).json();
    assert.equal(
      report.runningRevision,
      health.revision,
      "Mixed deployment revisions",
    );
    assert.equal(report.summary.attempted, 40);
    for (const path of ["/mcp", "/api/me"]) {
      const refused = await read(path, 401);
      assert.equal((await refused.json()).error, "Unauthorized");
    }
    assert.equal(report.rows.length, 40);
    console.log(
      "PASS public frontend, database, AI configuration, report and authentication boundaries",
      health.revision,
    );
    break;
  } catch (error) {
    if (attempt === 3) throw error;
    console.warn("Retrying after possible cold start", attempt, error.message);
    await wait(10000);
  }
}
