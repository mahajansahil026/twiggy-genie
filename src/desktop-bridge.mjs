// Stdio adapter for desktop MCP clients. Each process gets a new simulation
// account. Keep the bearer inside this process and never log the messages.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
const live = "https://twiggy-genie-production-53b1cfae.up.railway.app";
const base = process.env.TWIGGY_ORIGIN || live;
const origin = new URL(base);
if (
  base !== live &&
  !(
    origin.protocol === "http:" &&
    origin.hostname === "127.0.0.1" &&
    base === origin.origin
  )
)
  throw Error("Invalid demo origin");
const remote = new Client({ name: "twiggy-desktop-bridge", version: "1.0.0" });
const bridge = new Server(
  { name: "twiggy-demo", version: "1.0.0" },
  {
    capabilities: { tools: {} },
    instructions:
      "Only simulate orders. Fresh Bengaluru vegetarian customer, no peanuts, INR 500 default cap. Preview and ask the customer to review before placing an order. Only place after a new unambiguous yes. Never print confirmation IDs.",
  },
);
const res = await fetch(base + "/api/eval/token", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    budget: 500,
  }),
  signal: AbortSignal.timeout(30000),
  redirect: "error",
});
if (!res.ok) throw Error("Demo profile unavailable");
const { token } = await res.json();
const headers = { Authorization: "Bearer " + token };
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  await remote.close().catch(() => {});
  await fetch(base + "/api/logout", {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  }).catch(() => {});
}
try {
  await remote.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      requestInit: { headers, redirect: "error" },
    }),
  );
  const listed = await remote.listTools();
  const names = new Set(listed.tools.map((t) => t.name));
  bridge.setRequestHandler(ListToolsRequestSchema, async () => listed);
  bridge.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    if (!names.has(params.name)) throw Error("Unknown demo tool");
    return remote.callTool({
      name: params.name,
      arguments: params.arguments ?? {},
    });
  });
  bridge.onclose = () => {
    void shutdown();
  };
  process.stdin.once("end", () => void shutdown());
  await bridge.connect(new StdioServerTransport());
} catch (e) {
  await shutdown();
  throw e;
}
