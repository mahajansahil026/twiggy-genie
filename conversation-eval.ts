import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { z } from "zod";
import {
  collection,
  observations,
  observe,
  score,
} from "./conversation-metrics.js";

export async function replay(input: z.infer<typeof collection>) {
  const { fresh, revision, mode } = await import("./eval-client.js");
  const rows: z.infer<typeof observations>["rows"] = [];
  for (const c of input.conversations) {
    const session = await fresh(c.profile);
    let state = await session.me();
    for (const [i, t] of c.turns.entries()) {
      const result = await session.turn(t.message);
      if (!result.complete) throw Error("Incomplete stream on turn " + (i + 1));
      const { advanced, suggested } = observe(result, state);
      rows.push({
        id: c.id,
        script: t.script,
        turn: i + 1,
        expected: t.expected,
        reply: result.reply.replace(/\b[a-f0-9]{16,}\b/gi, "[id]"),
        advanced,
        suggested,
        reviewed: null,
      });
      state = result;
    }
  }
  return observations.parse({
    source: input.source,
    mode,
    revision: revision ?? null,
    rows,
  });
}

async function main() {
  const [action, path, ...extra] = process.argv.slice(2);
  if (!path || extra.length || !["run", "score"].includes(action))
    throw Error(
      "Use npm run eval:conversations -- run <collection.json> or score <review.json>",
    );
  const input = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  const data =
    action === "run"
      ? await replay(collection.parse(input))
      : observations.parse(input);
  const dir = resolve(
    process.env.REPORT_DIR || "data/conversations",
    Date.now().toString(),
  );
  mkdirSync(dir, { recursive: true });
  const save = (name: string, value: unknown) =>
    writeFileSync(join(dir, name), JSON.stringify(value, null, 2) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
  const summary = score(data);
  save("review.json", data);
  save("scores.json", summary);
  console.log(JSON.stringify(summary, null, 2));
  console.log("Private review and scores saved in", dir);
}
if (import.meta.main)
  main().catch((err) => {
    if (err instanceof z.ZodError)
      console.error(
        "Invalid labels or input. Check",
        err.issues.map((i) => i.path.join(".")).join(", ") ||
          "conversation IDs",
      );
    else if (err instanceof SyntaxError)
      console.error("Invalid JSON. No scores published.");
    else console.error(err.message);
    process.exitCode = 1;
  });
