import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test, { type TestContext } from "node:test";
import express from "express";
import { authLimit, authRoutes, configureIngress } from "../src/auth-limit.js";

async function serve(t: TestContext, app: express.Express) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  );
  return "http://127.0.0.1:" + (server.address() as AddressInfo).port;
}
async function fixture(t: TestContext, env: NodeJS.ProcessEnv) {
  let now = 1234;
  const app = express();
  configureIngress(app, env);
  // Echo the selected IP in this isolated test only.
  app.post(
    authRoutes,
    authLimit(2, () => now),
    (req, res) => {
      res.send(req.ip);
    },
  );
  return {
    url: await serve(t, app),
    advance: () => {
      now += 60000;
    },
  };
}
const edgeEnv = { RAILWAY_SERVICE_ID: "test-service", TRUST_RAILWAY_EDGE: "1" };
const request = (
  url: string,
  path: string,
  headers: Record<string, string> = {},
) => fetch(url + "/api/" + path, { method: "POST", headers });

test("direct mode ignores spoofed IPs on login, signup and eval, even with only one flag", async (t) => {
  for (const env of [
    {},
    { RAILWAY_SERVICE_ID: "test" },
    { TRUST_RAILWAY_EDGE: "1" },
  ]) {
    const { url, advance } = await fixture(t, env);
    for (const [i, path] of ["login", "signup", "eval/token"].entries()) {
      const r = await request(url, path, {
        "x-real-ip": "192.0.2." + i,
        "x-forwarded-for": "198.51.100." + i,
      });
      if (i < 2) assert.equal(await r.text(), "127.0.0.1");
      else {
        assert.equal(r.status, 429);
        assert.equal(r.headers.get("retry-after"), "60");
      }
    }
    advance();
    assert.equal((await request(url, "login")).status, 200);
  }
});

test("two clients through one edge have independent limits and injected forwarding chains cannot rotate keys", async (t) => {
  const { url } = await fixture(t, edgeEnv);
  async function edge(client: string) {
    const proxy = express();
    proxy.post(authRoutes, async (req, res) => {
      // Model the edge overwriting the inbound X-Real-IP. Pass even a hostile
      // XFF chain through to exercise the application's own sanitization.
      const result = await request(url, req.path.slice(5), {
        "x-real-ip": client,
        "x-forwarded-for": req.get("x-forwarded-for") || client,
      });
      res.status(result.status).send(await result.text());
    });
    return serve(t, proxy);
  }
  const a = await edge("192.0.2.10"),
    b = await edge("198.51.100.13");
  for (const [i, path] of ["signup", "login", "eval/token"].entries()) {
    const response = await request(a, path, {
      "x-real-ip": "203.0.113." + i,
      "x-forwarded-for": "203.0.113.7, 192.0.2." + i,
    });
    if (i === 2) assert.equal(response.status, 429);
    else assert.equal(await response.text(), "192.0.2.10");
  }
  assert.equal(await (await request(b, "eval/token")).text(), "198.51.100.13");
  assert.equal((await request(a, "login")).status, 429);
});
test("reject malformed or missing ingress data and canonicalize IPv6", async (t) => {
  const { url } = await fixture(t, edgeEnv);
  for (const raw of ["", "garbage", "192.0.2.1, 192.0.2.2", "fe80::1%eth0"]) {
    assert.equal(
      (
        await request(url, "login", {
          "x-forwarded-for": "192.0.2.1",
          ...(raw ? { "x-real-ip": raw } : {}),
        })
      ).status,
      400,
    );
  }
  for (const forms of [
    ["2001:db8::1", "2001:db8:0::1", "2001:DB8::1"],
    ["192.0.2.1", "::ffff:c000:201", "::ffff:192.0.2.1"],
  ]) {
    for (const [i, form] of forms.entries()) {
      const r = await request(url, "login", { "x-real-ip": form });
      if (i < 2) assert.equal(await r.text(), forms[0]);
      else assert.equal(r.status, 429);
    }
  }
});
