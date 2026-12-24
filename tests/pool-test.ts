import { InferencePool } from "../src/agent/inference-pool.js";
import assert from "node:assert/strict";
const pool = new InferencePool(1, 2, 40);
const a = await pool.acquire(),
  b = pool.acquire(),
  c = pool.acquire();
assert(a);
assert.equal(await pool.acquire(), undefined);
a();
a();
const bRelease = await b;
assert(bRelease);
assert.equal(pool.stats().waiting, 1);
assert.equal(await c, undefined);
bRelease();
assert.deepEqual(pool.stats(), {
  queued: 2,
  refused: 2,
  active: 0,
  waiting: 0,
});
console.log(
  "FIFO, timeout removal, bounded overflow and duplicate release passed",
);
