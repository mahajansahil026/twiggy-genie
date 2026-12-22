import { read } from "./dataset.js";
import postgres from "postgres";
import { mkdirSync, readFileSync } from "node:fs";

import { createHash, randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";

export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const secret = () => randomBytes(32).toString("hex");
export async function password(value: string, salt: string) {
  return ((await promisify(scrypt)(value, salt, 64)) as Buffer).toString("hex");
}
mkdirSync("data", { recursive: true });
const restaurants = read("restaurants").map(({ description, ...r }: any) => r);
export const cities = [...new Set<string>(restaurants.map((r: any) => r.city))];
export const profile = z.object({
  city: z.string().refine((c) => cities.includes(c)),
  diet: z.enum(["jain", "veg", "eggetarian", "nonveg"]),
  allergens: z.array(z.string().max(40)).max(20).default([]),
  budget: z.number().int().positive().max(1000000).default(5000),
  address: z.string().max(200).default("City centre"),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export const databaseKind = process.env.DATABASE_URL ? "postgres" : "pglite";
if (process.env.NODE_ENV === "production" && !process.env.DATABASE_URL)
  throw Error("Production requires DATABASE_URL");
const remote = process.env.DATABASE_URL
  ? postgres(process.env.DATABASE_URL, {
      prepare: false,
      max: 6,
      connect_timeout: 8,
      idle_timeout: 20,
      ...(process.env.PGPASSWORD_FILE
        ? {
            password: () =>
              readFileSync(process.env.PGPASSWORD_FILE!, "utf8").trim(),
          }
        : {}),
    })
  : null;
const local = remote
  ? null
  : new (await import("@electric-sql/pglite")).PGlite(
      process.env.TEST_DB ? "memory://" : "data/pg",
    );
type Query = (q: string, p?: any[]) => Promise<any[]>;
const wrap =
  (db: any): Query =>
  async (q, p = []) =>
    remote ? await db.unsafe(q, p) : (await db.query(q, p)).rows;
export const sql = wrap(remote || local);
export async function tx(fn: (q: Query) => Promise<any>) {
  return remote
    ? remote.begin((t) => fn(wrap(t)))
    : local!.transaction((t) => fn(wrap(t)));
}
await sql(
  "create table if not exists accounts(id text primary key,email text unique, pass text, state jsonb not null)",
);
await sql(
  "create table if not exists sessions(token text primary key, owner text references accounts(id), expires bigint)",
);
await sql(
  "create table if not exists catalogue(id text primary key, item jsonb not null)",
);
await sql(
  "create table if not exists purchases(id text primary key, owner text references accounts(id), placed bigint, cancelled boolean default false, receipt jsonb)",
);
await sql("create index if not exists history on purchases(owner,placed desc)");
await sql(
  "create table if not exists invites(code text primary key, owner text references accounts(id), expires bigint)",
);
await sql(
  "create table if not exists model_usage(day text primary key, requests integer not null)",
);
export async function reserveInference() {
  const limit = Number(process.env.OPENAI_DAILY_LIMIT || 150);
  if (!Number.isSafeInteger(limit) || limit < 1) return false;
  const day = new Date().toISOString().slice(0, 10);
  const reserved = await sql(
    "insert into model_usage values($1,1) on conflict(day) do update set requests=model_usage.requests+1 where model_usage.requests<$2 returning requests",
    [day, limit],
  );
  return reserved.length === 1;
}
const dishes = read("dishes");
if (dishes.length !== 3000 || restaurants.length !== 120)
  throw Error("Invalid dataset");
await sql(
  "insert into catalogue select v->>'id',v from jsonb_array_elements($1::text::jsonb) v on conflict(id) do nothing",
  [JSON.stringify([...restaurants, ...dishes])],
);
export const items: any = Object.fromEntries(
  (await sql("select * from catalogue")).map((x) => [x.id, x.item]),
);
export const menu: any[] = Object.values(items).filter(
  (x: any) => x.restaurant_id,
);
export const centre = (city: string) => {
  const rs = restaurants.filter((r: any) => r.city === city);
  const avg = (k: string) =>
    rs.reduce((s: number, r: any) => s + r[k], 0) / rs.length;
  return { lat: avg("lat"), lng: avg("lng") };
};
export const centres = Object.fromEntries(cities.map((c) => [c, centre(c)]));
export async function session(owner: string) {
  const token = secret();
  await sql("insert into sessions values($1,$2,$3)", [
    hash(token),
    owner,
    Date.now() + 7 * 86400000,
  ]);
  return { token };
}
export async function change(
  owner: string,
  fn: (state: any, q: Query) => Promise<any>,
) {
  return tx(async (q) => {
    const [{ state }] = await q(
      "select state from accounts where id=$1 for update",
      [owner],
    );
    const result = await fn(state, q);
    await q("update accounts set state=$1::text::jsonb where id=$2", [
      JSON.stringify(state),
      owner,
    ]);
    return result;
  });
}
export async function inviteOwner(code: string, query: Query = sql) {
  const [invite] = await query(
    "select owner from invites where code=$1 and expires>$2",
    [code, Date.now()],
  );
  return invite?.owner as string | undefined;
}
export const stateFor = async (owner: string) =>
  (await sql("select state from accounts where id=$1", [owner]))[0].state;
export const initial = (p: any) => ({
  profile: p,
  cart: {},
  version: 0,
  rules: {},
});
export function order(row: any) {
  const steps = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ];
  return {
    order_id: row.id,
    placed: Number(row.placed),
    ...row.receipt,
    status: row.cancelled
      ? "CANCELLED"
      : steps[
          Math.min(
            4,
            Math.max(0, Math.floor((Date.now() - Number(row.placed)) / 15000)),
          )
        ],
  };
}
