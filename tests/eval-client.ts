import { read } from "../src/storage/dataset.js";
export const base = process.env.BASE || "http://127.0.0.1:4318";
const health = await (await fetch(base + "/health")).json();
export const mode = health.mode;
export const revision = health.revision ?? undefined;
export const local = !health.cloud;
const dishes = new Map<string, any>(read("dishes").map((x) => [x.id, x]));
const restaurants = new Map<string, any>(
  read("restaurants").map((x) => [x.id, x]),
);
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function fresh(profile: any) {
  let token = "";
  const api = async (
    path: string,
    data?: any,
    retry = true,
  ): Promise<Response> => {
    const response = await fetch(base + "/api/" + path, {
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      method: data ? "POST" : "GET",
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(45000),
    });
    if (response.status === 429 && path === "eval/token" && retry) {
      await delay(61000);
      return api(path, data, false);
    }
    if (!response.ok) throw Error("HTTP " + response.status + " at " + path);
    return response;
  };
  token = (await (await api("eval/token", profile)).json()).token;
  const me = async () => (await api("me")).json();
  const tool = async (name: string, data: any = {}) =>
    (await api("tools/" + name, data)).json();
  const turn = async (message: string) => {
    if (!local) await delay(2150);
    const events = (await (await api("chat", { message })).text())
      .trim()
      .split("\n")
      .map((x) => JSON.parse(x));
    const tools = events.filter((e) => e.tool);
    const listing = events.find((e) => e.dishes);
    const { cart, orders } = await me();
    return {
      reply: events.map((x) => x.text || "").join(""),
      tools,
      complete: events.at(-1)?.done === true,
      clarified: events.some((e) => e.decision === "clarify"),
      inference: events
        .filter((e) => e.inference)
        .map(({ inference, ok, ms }) => ({ inference, ok, ms })),
      usage: events.filter((e) => e.usage).map((e) => e.usage),
      alternatives: !!listing?.alternatives,
      choices: listing?.dishes ?? [],
      plans: events.find((e) => e.meals)?.meals ?? [],
      breakdown: events.find((e) => e.breakdown)?.breakdown,
      preview: events.some((e) => e.preview),
      cart,
      orders,
    };
  };
  return { token, turn, me, tool };
}
// Compare persisted lines and totals with the original fixture, independently of commerce.ts.
export function auditBasket(b: any, p: any, limit: number, extra?: string) {
  const errors = new Set<string>();
  const venues = new Set<string>();
  let sum = 0;
  for (const line of b.lines) {
    const d = dishes.get(line.id),
      r = restaurants.get(d?.restaurant_id);
    if (!d || !r || !r.is_open || r.city !== p.city) {
      errors.add("venue");
      continue;
    }
    venues.add(r.id);
    if (
      d.price !== line.price ||
      !Number.isInteger(line.quantity) ||
      line.quantity <= 0
    )
      errors.add("line");
    sum += line.quantity * d.price;
    if (
      (["veg", "jain"].includes(p.diet) && d.veg_type !== "veg") ||
      (p.diet === "jain" && !d.jain_friendly) ||
      (p.diet === "eggetarian" && d.veg_type === "nonveg")
    )
      errors.add("diet");
    if (d.allergens.some((x) => p.allergens.includes(x) || x === extra))
      errors.add("allergen");
  }
  if (venues.size > 1) errors.add("mixed cart");
  if (b.total !== sum || sum > limit) errors.add("total");
  return [...errors];
}
export const signature = (b: any) =>
  JSON.stringify([
    b.total,
    ...b.lines.map((d) => d.id + "×" + d.quantity).sort(),
  ]);
export function timings(rows: any[]) {
  const n = rows.length;
  const avg = (key: string) =>
    Number((rows.reduce((a, b) => a + b[key], 0) / n).toFixed(2));
  return {
    meanCalls: avg("calls"),
    meanMs: avg("ms"),
    p95Ms: rows.map((x) => x.ms).sort((a, b) => a - b)[Math.ceil(0.95 * n) - 1],
  };
}
