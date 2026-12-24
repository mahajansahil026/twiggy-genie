import { remember } from "./commerce/taste.js";
import { clearTraces, readTraces, traceTurn } from "./traces.js";
import { focusStats, generative } from "./agent/focus.js";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { semantic } from "./agent/rank.js";
import { readFileSync, existsSync } from "node:fs";
import express from "express";
import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  sql,
  databaseKind,
  inviteOwner,
  items,
  change,
  session,
  profile,
  initial,
  secret,
  hash,
  password,
  stateFor,
  order,
  cities,
} from "./storage/db.js";
import { run, specs, cart, edit, compareGroup, guestList } from "./commerce/commerce.js";
import { encoderPool, decoderPool } from "./agent/inference-pool.js";
import { chat, port, model, currentPreview, forgetSession } from "./agent/agent.js";
import { authRoutes, authLimit, configureIngress } from "./auth-limit.js";
const app = express();
configureIngress(app, process.env);
app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer");
  if (
    req.headers.origin &&
    !["http://" + req.headers.host, "https://" + req.headers.host].includes(
      req.headers.origin,
    ) &&
    req.headers.origin !== process.env.INSPECTOR_ORIGIN
  )
    return res.sendStatus(403);
  next();
});
// Only serve recorded evaluation files. Never run a benchmark on a visitor request.
const hostedReport =
  !!process.env.RAILWAY_SERVICE_ID &&
  existsSync("reports/railway/results.json");
const reportDir = hostedReport ? "reports/railway/" : "reports/";
const runningRevision =
  (process.env.RAILWAY_GIT_COMMIT_SHA || process.env.APP_REVISION)?.match(
    /^[a-f0-9]{7,12}/i,
  )?.[0] || null;
function report(
  name:
    | "results"
    | "repeated"
    | "challenges"
    | "feasibility"
    | "checkout"
    | "phase8"
    | "load",
) {
  const path = reportDir + name + ".json";
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}
// Only the bundled production reports are immutable for a release.
let snapshot: string | undefined;
app.get("/api/report", (_, res) => {
  if (snapshot) return res.type("json").send(snapshot);
  const sample = report("results") ?? { rows: [] };
  const checks = report("checkout");
  const feasibility = report("feasibility");
  const json = JSON.stringify({
    ...sample,
    runningRevision,
    phase10: existsSync("reports/phase10/summary.json")
      ? JSON.parse(readFileSync("reports/phase10/summary.json", "utf8"))
      : undefined,
    phase9: existsSync("reports/phase9/summary.json")
      ? JSON.parse(readFileSync("reports/phase9/summary.json", "utf8"))
      : undefined,
    phase8: existsSync("reports/phase8/local.json")
      ? {
          before: JSON.parse(
            readFileSync("reports/phase8/baseline.json", "utf8"),
          ).summary,
          after: JSON.parse(readFileSync("reports/phase8/local.json", "utf8"))
            .summary,
          hindi: JSON.parse(
            readFileSync("reports/phase8/hindi-test.json", "utf8"),
          ),
          english: JSON.parse(
            readFileSync("reports/phase7/holdout.json", "utf8"),
          ).summary,
          hosted: hostedReport ? report("phase8")?.summary : undefined,
          load:
            hostedReport && report("phase8")?.summary
              ? report("load")?.levels
              : undefined,
        }
      : undefined,
    experiments: existsSync("reports/research/summary.json")
      ? JSON.parse(readFileSync("reports/research/summary.json", "utf8"))
      : null,
    checkout: checks && checks.revision === sample.revision ? checks : null,
    source: hostedReport ? "Railway · Singapore" : "Local benchmark",
    repeated: report("repeated")?.summary ?? null,
    extended: report("challenges")?.summary ?? null,
    diagnostics:
      feasibility?.revision === sample.revision && feasibility?.rows
        ? feasibility.rows
        : existsSync("reports/feasibility.json")
          ? JSON.parse(readFileSync("reports/feasibility.json", "utf8")).rows
          : [],
  });
  if (hostedReport) snapshot = json;
  res.type("json").send(json);
});
app.get("/health", async (_, res) => {
  try {
    await sql("select 1");
  } catch {
    return res.status(503).json({ ok: false });
  }
  res.json({
    database: databaseKind,
    focusSharing: focusStats(),
    inferenceQueue: {
      encoder: encoderPool.stats(),
      decoder: decoderPool.stats(),
    },
    ranking: semantic ? "MiniLM" : "structured",
    revision: runningRevision,
    ok: true,
    cities,
    cloud: !!process.env.OPENAI_API_KEY,
    mode: process.env.OPENAI_API_KEY
      ? model
      : generative
        ? "FLAN-T5 + MiniLM"
        : semantic
          ? "MiniLM + rules"
          : "Local rules",
  });
});
const attempts = new Map<string, number>();
setInterval(() => attempts.clear(), 60000).unref();
app.post(authRoutes, authLimit(), async (req, res) => {
  let owner = secret(),
    email: string | null = null,
    pass: string | null = null;
  if (req.path != "/api/eval/token") {
    email = z.email().max(254).parse(req.body.email).toLowerCase();
    const pw = z.string().min(8).max(128).parse(req.body.password);
    if (req.path === "/api/login") {
      const [user] = await sql("select id,pass from accounts where email=$1", [
        email,
      ]);
      const derived = await password(pw, user?.id || owner);
      if (
        !user ||
        !timingSafeEqual(Buffer.from(user.pass), Buffer.from(derived))
      )
        return res.status(401).json({ error: "Invalid credentials" });
      return res.json(await session(user.id));
    }
    pass = await password(pw, owner);
  }
  const p = profile.parse(req.body);
  await sql("insert into accounts values($1,$2,$3,$4::text::jsonb)", [
    owner,
    email,
    pass,
    JSON.stringify(initial(p)),
  ]);
  res.json(await session(owner));
});
app.use(["/api", "/mcp"], async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  const [row] = token
    ? await sql("select owner from sessions where token=$1 and expires>$2", [
        hash(token),
        Date.now(),
      ])
    : [];
  if (!row) return res.status(401).json({ error: "Unauthorized" });
  Object.assign(res.locals, { owner: row.owner, token });
  next();
});
const item = z
  .object({
    id: z.string(),
    name: z.string(),
    restaurant_id: z.string(),
    price: z.number(),
    eta: z.number(),
  })
  .passthrough();
const basket = {
  lines: z.array(item),
  total: z.number(),
  eta: z.number(),
  version: z.number(),
  // Historical receipts from before this field was introduced still work.
  limits: z
    .object({
      cap: z.number().int(),
      remaining: z.number().int(),
      diet: z.string(),
      excludes: z.array(z.string()),
      minutes: z.number().int().optional(),
    })
    .optional(),
  retained_limits: z.boolean().optional(),
  hold: z
    .object({
      message: z.string(),
      dish_ids: z.array(z.string()),
      can_replace: z.boolean().optional(),
    })
    .optional(),
  groupLocked: z.boolean().optional(),
  sharing: z.boolean().optional(),
  shares: z
    .array(z.object({ label: z.string(), total: z.number() }))
    .optional(),
  split: z
    .object({ name: z.string(), total: z.number(), combined: z.number() })
    .passthrough()
    .optional(),
  next: z
    .object({ name: z.string(), total: z.number() })
    .passthrough()
    .optional(),
};
const listing = { count: z.number(), dishes: z.array(item) };
const receipt = { ...basket, order_id: z.string(), status: z.string() };
const outputs: any = {
  search_restaurants: {
    ...listing,
    groups: z
      .array(
        z
          .object({
            restaurant: z.string(),
            total: z.number(),
            eta: z.number(),
            remaining: z.number(),
            rating: z.number(),
            labels: z.array(z.string()),
            lines: z.array(item),
          })
          .passthrough(),
      )
      .optional(),
    personalizedOrders: z.number().optional(),
    ranking: z
      .object({ method: z.string(), ok: z.boolean(), ms: z.number() })
      .optional(),
    version: z.number().optional(),
    breakdown: z
      .object({
        city: z.string(),
        matched: z.number(),
        open: z.number(),
        diet: z.number(),
        allergens: z.number(),
        preferences: z.number(),
        budget: z.number(),
        eta: z.number(),
      })
      .passthrough()
      .optional(),
    meals: z
      .array(
        z
          .object({
            lines: z.array(item),
            total: z.number(),
            eta: z.number(),
            split: z.boolean(),
            quantity: z.number(),
            remaining: z.number(),
            labels: z.array(z.string()),
          })
          .passthrough(),
      )
      .optional(),
    explanation: z.string().optional(),
    meal_stats: z
      .object({
        cap: z.number(),
        pairs: z.number(),
        minimum: z.number().nullable(),
      })
      .passthrough()
      .optional(),
  },
  get_menu: { ...listing, version: z.number().optional() },
  add_to_cart: basket,
  view_cart: basket,
  preview_order: {
    ...basket,
    confirmation_id: z.string(),
    expires_at: z.number(),
    high_value: z.boolean(),
  },
  place_order: {
    status: z.string(),
    order_id: z.string().optional(),
    total: z.number(),
    second_confirmation_id: z.string().optional(),
  },
  track_order: receipt,
  cancel_order: receipt,
};
app.post("/mcp", async (req, res) => {
  const server = new McpServer({ name: "Twiggy", version: "1.0.0" });
  const uri = "ui://twiggy/cart.html";
  const widget = existsSync("dist/cart.html");
  if (widget)
    server.registerResource(
      "Twiggy cart",
      uri,
      { mimeType: RESOURCE_MIME_TYPE },
      async () => ({
        contents: [
          {
            uri,
            mimeType: RESOURCE_MIME_TYPE,
            text: readFileSync("dist/cart.html", "utf8"),
          },
        ],
      }),
    );
  for (const name of Object.keys(specs)) {
    const [description, inputSchema] = specs[name];
    server.registerTool(
      name,
      {
        ...(widget && name === "view_cart"
          ? { _meta: { ui: { resourceUri: uri } } }
          : {}),
        description,
        inputSchema,
        outputSchema: z.object(outputs[name]).passthrough(),
      },
      async (args: any) => {
        try {
          const data = await run(res.locals.owner, name, args);
          return {
            structuredContent: data,
            content: [{ type: "text" as const, text: JSON.stringify(data) }],
          };
        } catch (e: any) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: /^[A-Z_]+$/.test(e.message)
                  ? e.message
                  : "REQUEST_FAILED",
              },
            ],
          };
        }
      },
    );
  }
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.all("/mcp", (_, res) => res.sendStatus(405));
app.get("/api/traces", (_, res) =>
  res.json(readTraces(hash(res.locals.token))),
);
app.delete("/api/traces", (_, res) => {
  clearTraces(hash(res.locals.token));
  res.json({ ok: true });
});
app.post("/api/logout", async (_, res) => {
  await sql("delete from sessions where token=$1", [hash(res.locals.token)]);
  clearTraces(hash(res.locals.token));
  forgetSession(hash(res.locals.token));
  res.json({ ok: true });
});
app.delete("/api/token", async (_, res) => {
  await sql("delete from sessions where owner=$1 and token<>$2", [
    res.locals.owner,
    hash(res.locals.token),
  ]);
  res.json({ ok: true });
});
app.post("/api/token", async (_, res) =>
  res.json(await session(res.locals.owner)),
);
// Explicit preferences only re-rank eligible dishes, never change checkout rules.
app.post("/api/taste", async (req, res) => {
  const input = z
    .discriminatedUnion("vote", [
      z.object({ vote: z.literal("reset") }).strict(),
      z
        .object({
          vote: z.enum(["like", "less", "remove"]),
          id: z.string().regex(/^D\d{4}$/),
        })
        .strict(),
    ])
    .parse(req.body);
  await change(res.locals.owner, async (s) => {
    if (input.vote === "reset") {
      s.ratings = [];
      s.tasteSince = Date.now();
    } else {
      const dish = items[input.id];
      if (!dish?.restaurant_id) throw Error("UNKNOWN_DISH");
      const name = dish.name.split(" (")[0];
      s.ratings = remember(s.ratings, name, input.vote).map((x) =>
        x.name === name ? { ...x, id: input.id } : x,
      );
    }
  });
  res.json({ ok: true });
});
app.post("/api/profile", async (req, res) => {
  const p = profile.parse(req.body);
  await change(res.locals.owner, async (s) => {
    delete s.next;
    delete s.split;
    s.profile = p;
    s.version++;
    delete s.preview;
    cart(s);
  });
  res.json(p);
});
// Read the cart and receipts from the same database snapshot. Recheck this
// connection's session on every event, including after logout in another tab.
async function accountSnapshot(owner: string, key: string) {
  const [row] = await sql(
    `select a.state, (
       select json_agg(p order by p.placed desc, p.id)
       from (select id, placed, cancelled, receipt from purchases
             where owner=$1 order by placed desc, id limit 20) p
     ) as receipts
     from accounts a join sessions s on a.id=s.owner
     where a.id=$1 and s.token=$2 and s.expires>$3`,
    [owner, key, Date.now()],
  );
  if (!row) return;
  return {
    profile: row.state.profile,
    ratings: row.state.ratings ?? [],
    tasteSince: row.state.tasteSince ?? 0,
    freshness: currentPreview(key, row.state.preview, hash),
    cart: cart(row.state),
    orders: (row.receipts ?? []).map(order),
  };
}
app.get("/api/me", async (_, res) => {
  const account = await accountSnapshot(
    res.locals.owner,
    hash(res.locals.token),
  );
  if (!account) return res.sendStatus(401);
  res.json(account);
});
app.get("/api/events", (_, res) => {
  res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  const key = hash(res.locals.token);
  let last = "",
    silent = 0;
  let timer: ReturnType<typeof setTimeout>;
  async function update() {
    try {
      const current = await accountSnapshot(res.locals.owner, key);
      if (res.destroyed || res.writableEnded) return;
      if (!current) return res.end();
      const next = JSON.stringify(current);
      if (next !== last) {
        res.write("data: " + next + "\n\n");
        last = next;
        silent = 0;
      } else if (++silent >= 5) {
        res.write(": keep-alive\n\n");
        silent = 0;
      }
      timer = setTimeout(update, 3000);
    } catch {
      res.end();
    }
  }
  res.on("close", () => clearTimeout(timer));
  void update();
});
app.post("/api/tools/:name", async (req, res) => {
  if (!Object.hasOwn(specs, req.params.name)) return res.sendStatus(404);
  res.json(await run(res.locals.owner, req.params.name, req.body));
});
app.post("/api/group-plan", async (req, res) => {
  const state = await stateFor(res.locals.owner);
  const args = z
    .object({
      friends: guestList,
      max_price: z.number().int().positive().optional(),
      max_eta_minutes: z.number().int().positive().optional(),
    })
    .parse(req.body);
  res.json(compareGroup(state, args.friends, args));
});
app.post("/api/invite", async (_, res) => {
  const code = secret();
  await change(res.locals.owner, async (s, q) => {
    if (s.groupLocked) throw Error("GROUP_LOCKED");
    await q("insert into invites values($1,$2,$3)", [
      hash(code),
      res.locals.owner,
      Date.now() + 3600000,
    ]);
    s.sharing = true;
    s.version++;
    delete s.preview;
  });
  res.json({ code });
});
app.delete("/api/invite", async (_, res) => {
  await change(res.locals.owner, async (s, q) => {
    await q("delete from invites where owner=$1", [res.locals.owner]);
    delete s.sharing;
    delete s.groupLocked;
    delete s.preview;
    s.version++;
  });
  res.json({ ok: true });
});
app.post("/api/group/reopen", async (_, res) => {
  await change(res.locals.owner, async (s) => {
    if (!s.sharing || !s.groupLocked) throw Error("NO_LOCKED_GROUP");
    delete s.groupLocked;
    delete s.preview;
    s.version++;
  });
  res.json({ ok: true });
});
app.post("/api/join", async (req, res) => {
  const code = hash(z.string().max(128).parse(req.body.code));
  const owner = await inviteOwner(code);
  if (!owner || owner === res.locals.owner)
    return res.status(403).json({
      error: "Invite expired or unavailable. Ask the host for a new link.",
    });
  const alias = z
    .string()
    .trim()
    .max(22)
    .regex(/^[\p{L}\p{M}0-9 .'-]*$/u)
    .optional()
    .parse(req.body.label);
  const id = z
    .string()
    .regex(/^D\d{4}$/)
    .parse(req.body.dish_id);
  const guest = await stateFor(res.locals.owner);
  const key = hash(owner + "." + res.locals.owner);
  // Serialize with both revocation and checkout. Recheck the invite after
  // acquiring the host's row lock, before touching any quantities.
  const result = await change(owner, async (s, q) => {
    if ((await inviteOwner(code, q)) !== owner) return null;
    if (s.groupLocked || s.preview?.expires_at > Date.now())
      throw Error("GROUP_LOCKED");
    if (s.split || s.next) throw Error("MEAL_IN_PROGRESS");
    s.sharing = true;
    s.members ??= {};
    const all = Object.values(s.members) as any[];
    if (!s.members[key] && all.length >= 7) throw Error("GROUP_FULL");
    const label = alias || "Guest " + (all.length + 1);
    if (
      !s.members[key] &&
      (all.some((x) => x.label.toLowerCase() === label.toLowerCase()) ||
        /^(host|guest \d+)$/i.test(alias || ""))
    )
      throw Error("NAME_TAKEN");
    const member = (s.members[key] ??= { label, portions: {} });
    const line = { dish_id: id, quantity: 1 };
    const personal = edit(
      { ...initial(guest.profile), cart: { ...member.portions } },
      line,
    );
    try {
      edit(s, line);
    } catch {
      throw Error("HOST_CART_CONFLICT");
    }
    member.portions[id] = (member.portions[id] || 0) + 1;
    return { ok: true, label: member.label, total: personal.total };
  });
  if (!result)
    return res.status(403).json({ error: "Invite expired or unavailable." });
  res.json(result);
});
// A session has a single active preview and selection. Two tabs must not
// interleave changes to them while an earlier turn is still running.
const activeTurns = new Set<string>();
app.post("/api/chat", async (req, res) => {
  const message = z.string().trim().min(1).max(600).parse(req.body.message);
  const key = hash(res.locals.token);
  if (activeTurns.has(key))
    return res.status(409).json({
      error: "Another message is still being processed. Wait for it to finish.",
    });
  const id = "chat:" + res.locals.owner;
  const n = attempts.get(id) || 0;
  if (n >= 35) return res.sendStatus(429);
  attempts.set(id, n + 1);
  res.set({
    "Content-Type": "application/x-ndjson",
    "X-Accel-Buffering": "no",
  });
  const trace = traceTurn(key);
  let completed: string | undefined;
  const emit = (data: any) => {
    trace.record(data);
    res.write(JSON.stringify(data) + "\n");
  };
  emit({ start: true });
  activeTurns.add(key);
  try {
    const answer = await chat(
      res.locals.token,
      key,
      message,
      emit,
      req.body.language === "hi-IN" ? "hi-IN" : "en-IN",
      req.body.expectedPreview,
      req.body.guestSearch === true,
    );
    // Tool and AI events have already streamed. Flush the final answer in
    // short phrases without a timer or an extra browser render per word.
    for (const chunk of answer.match(/(?:\S+\s*){1,6}/g) || []) {
      emit({ text: chunk });
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    completed = answer;
    emit({ done: true });
    res.end();
  } finally {
    trace.finish(completed);
    activeTurns.delete(key);
  }
});
app.use(
  express.static("dist", {
    setHeaders(res, path) {
      // Vite fingerprints these files. Never cache sessions, previews or HTML.
      if (/[\\/]assets[\\/][^\\/]+-[\w-]{8}\.(?:js|css|woff2)$/.test(path))
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      else if (path.endsWith(".webp"))
        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    },
  }),
);
app.use((e: any, _req: any, res: any, _next: any) => {
  if (res.headersSent) return res.end();
  const error =
    e instanceof z.ZodError
      ? "Invalid input"
      : e.code === "23505"
        ? "Already registered"
        : /^[A-Z_]+$/.test(e.message)
          ? e.message
          : "Request failed";
  res.status(400).json({ error });
});
app.listen(Number(port), process.env.HOST || "127.0.0.1", () =>
  console.log("Twiggy listening on " + port),
);
