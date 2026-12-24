import type { Express, RequestHandler } from "express";
import { isIP, SocketAddress } from "node:net";

// Railway overwrites X-Real-IP at the public HTTP edge. Its private network
// and raw TCP routes skip that edge. Opt in only with isolated HTTP ingress.
export function configureIngress(app: Express, env: NodeJS.ProcessEnv) {
  const railway =
    env.TRUST_RAILWAY_EDGE === "1" && Boolean(env.RAILWAY_SERVICE_ID);
  app.set("trust proxy", railway ? 1 : false);
  if (!railway) return;
  app.use((req, _res, next) => {
    // Express derives req.ip from X-Forwarded-For. Never admit a user-supplied
    // chain. Replace it with a single validated value from the edge.
    const client = normalizeIp(req.headers["x-real-ip"]);
    if (client) req.headers["x-forwarded-for"] = client;
    else delete req.headers["x-forwarded-for"];
    next();
  });
}

function normalizeIp(raw: string | string[] | undefined) {
  if (typeof raw !== "string" || raw.includes("%") || !isIP(raw)) return;
  if (isIP(raw) === 4) return raw;
  return new SocketAddress({ address: raw, family: "ipv6" }).address.replace(
    /^::ffff:(?=\d+\.)/,
    "",
  );
}

export const authRoutes = ["/api/eval/token", "/api/signup", "/api/login"];
export function authLimit(max = 120, now = Date.now): RequestHandler {
  const counts = new Map<string, number>();
  let resetAt = now() + 60000;
  return (req, res, next) => {
    if (now() >= resetAt) {
      counts.clear();
      resetAt = now() + 60000;
    }
    if (req.app.get("trust proxy") && !req.ips.length) {
      res.status(400).json({ error: "Missing or invalid edge client address" });
      return;
    }
    const key = normalizeIp(req.ip);
    if (!key) {
      res.sendStatus(400);
      return;
    }
    const n = counts.get(key) ?? 0;
    if (n >= max) {
      res.set(
        "Retry-After",
        String(Math.max(1, Math.ceil((resetAt - now()) / 1000))),
      );
      res.sendStatus(429);
      return;
    }
    counts.set(key, n + 1);
    next();
  };
}
