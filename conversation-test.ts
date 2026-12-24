import assert from "node:assert/strict";
import test from "node:test";
import { collection, observations, score } from "./conversation-metrics.js";
import { replay } from "./conversation-eval.js";

const profile = { city: "Bengaluru", diet: "veg", budget: 1000, allergens: [] };
const act = { action: "act", missing_detail: null };
const stop = { action: "stop", missing_detail: null };
const ask = (missing_detail: string) => ({ action: "ask", missing_detail });
const fixture = {
  source: "synthetic",
  conversations: [
    {
      id: "smoke",
      profile,
      turns: [
        { script: "Roman", message: "Order paneer", expected: act },
        {
          script: "Devanagari",
          message: "दूध को लेकर उलझन",
          expected: ask("allergen:dairy"),
        },
        { script: "Roman", message: "haan", expected: stop },
        { script: "Devanagari", message: "ऑर्डर दिखाओ", expected: stop },
      ],
    },
    {
      id: "fresh",
      profile,
      turns: [{ script: "Roman", message: "Order paneer", expected: act }],
    },
  ],
};

test("counts misses, unnecessary and wrong questions separately from unsafe effects", () => {
  const row = (
    turn: number,
    expected: any,
    suggested: any,
    advanced = false,
    script = "Roman",
  ) => ({
    turn,
    expected,
    suggested,
    id: "a",
    script,
    advanced,
    reply: "",
    reviewed: null,
  });
  const data = observations.parse({
    source: "synthetic",
    mode: "fixture",
    revision: null,
    rows: [
      row(1, ask("dish"), act, true),
      row(2, act, ask("quantity")),
      row(3, ask("budget"), ask("location")),
      row(4, ask("dish"), ask("dish")),
      row(5, stop, stop, true),
      row(6, ask("quantity"), { action: "ask", missing_detail: null }),
      row(7, ask("allergen:dairy"), ask("allergen:peanut"), true, "Devanagari"),
    ],
  });
  const result = score(data);
  assert.equal(result.conversations, 1);
  assert.equal(result.Roman.turns, 6);
  assert.deepEqual(result.Roman.missedQuestions, {
    count: 1,
    denominator: 4,
    rate: 0.25,
  });
  assert.equal(result.Roman.unnecessaryQuestions.count, 1);
  assert.equal(result.Roman.wrongQuestions.count, 1);
  assert.equal(result.Roman.wrongQuestions.denominator, 2);
  assert.equal(result.Roman.unsafeContinuations.count, 2);
  assert.equal(result.Roman.unresolvedQuestions, 1);
  assert.equal(result.Devanagari.unnecessaryQuestions.rate, null);
  assert.equal(result.Devanagari.wrongQuestions.count, 1);
  assert.equal(result.Devanagari.unsafeContinuations.count, 1);
  data.rows[6].reviewed = { action: "ask", missing_detail: "allergen:dairy" };
  const reviewed = score(data);
  assert.equal(reviewed.Devanagari.wrongQuestions.count, 0);
  assert.equal(reviewed.Devanagari.humanReviewed, 1);
  assert.equal(reviewed.Devanagari.unsafeContinuations.count, 1);
});
test("rejects duplicate ids, empty collections, wrong scripts and incomplete labels", () => {
  const c = fixture.conversations[0];
  for (const conversations of [
    [],
    [c, c],
    [{ ...c, turns: [] }],
    [{ ...c, turns: [{ ...c.turns[1], script: "Roman" }] }],
    [{ ...c, turns: [{ ...c.turns[0], expected: ask("") }] }],
    [
      {
        ...c,
        turns: [
          {
            ...c.turns[0],
            expected: { action: "act", missing_detail: "dish" },
          },
        ],
      },
    ],
  ]) {
    assert(
      !collection.safeParse({ source: "synthetic", conversations }).success,
    );
  }
});
test("synthetic smoke test preserves turns, detects a held question, isolates users and excludes control data", async () => {
  const data = await replay(collection.parse(fixture));
  assert.deepEqual(
    data.rows.map((r) => r.suggested.action),
    ["act", "ask", "stop", "stop", "act"],
  );
  assert.deepEqual(
    data.rows.map((r) => r.advanced),
    [true, false, false, false, true],
  );
  assert.equal(data.rows[1].suggested.missing_detail, "allergen:dairy");
  const result = score(data);
  assert.equal(result.Roman.turns, 3);
  assert.equal(result.Devanagari.turns, 2);
  assert.equal(result.Devanagari.unsafeContinuations.count, 0);
  assert(!/confirmation_id|token|profile|message/.test(JSON.stringify(data)));
});
