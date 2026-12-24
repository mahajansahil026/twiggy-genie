import { z } from "zod";
import { editIntent } from "./intent.js";
import { changeLimits, findLine } from "./followup.js";
import { parsePeople } from "./recovery.js";
import { encode, semantic } from "./rank.js";

const schema = z
  .object({
    operation: z.enum([
      "increase",
      "decrease",
      "set",
      "multiply",
      "clarify",
      "undo",
    ]),
    value: z.number().int().min(0).max(100).optional(),
    statedTotal: z.number().int().min(0).max(100).optional(),
    rejected: z.number().int().optional(),
    target: z.string().max(80).optional(),
    suffix: z.string().max(160).optional(),
  })
  .strict();
type Plan = z.infer<typeof schema>;
const amount =
  "(one|two|three|four|five|six|seven|eight|nine|ten|zero|[0-9]{1,3})";
const numeral = (s: string) => parsePeople("for " + s);
function plan(text: string): Plan | undefined {
  const s = text
    .replace(
      /^(?:(?:actually|please|sorry|wait|no wait|instead|on second thought|just kidding|just|hey|yes but|yes, but)[, ]+|(?:could|can|would) you )+/,
      "",
    )
    .replace(/,? (?:please|thanks|instead)$/, "")
    .replace(
      /,? (?:and |but )?(?:keep (?:everything|it|the total|the bill)|(?:only )?if (?:it costs|(?:the )?(?:total|bill|price) (?:is|stays))) (?=below |less than |under |within |up to |at most )/,
      " ",
    )
    .replace(/,? but (?=without |avoid |skip |no )/, " ");
  const suffix = s.match(
    /(?:,? (?:and )?)((?:under|below|within|less than|at most|without|avoid|skip|omit|exclude|no |up to|budget).*)$/,
  )?.[1];
  const core = suffix
    ? s.slice(0, -suffix.length).replace(/(?:,? and |,? )$/, "")
    : s;
  const make = (
    operation: Plan["operation"],
    value?: number,
    target?: string,
    rejected?: number,
  ): Plan => {
    const p = schema.safeParse({ operation, value, rejected, target, suffix });
    if (!p.success || (value === rejected && rejected !== undefined))
      return { operation: "clarify" };
    return p.data;
  };
  // An independent total is a cross-check, not a second edit.
  const both = core.match(
    new RegExp(
      "^(?:add |give me |get me )?" +
        amount +
        " (?:more|extra)(?: portions?)?,? (?:so |making |for )?(?:a total of )?" +
        amount +
        " (?:in )?total$",
    ),
  );
  if (both) {
    const proposal = schema.safeParse({
      operation: "increase",
      value: numeral(both[1]),
      statedTotal: numeral(both[2]),
      suffix,
    });
    return proposal.success ? proposal.data : make("clarify");
  }
  const amended = core.match(
    new RegExp(
      "^" +
        amount +
        " more[, .]+(?:wait|sorry|actually)[, ]+(?:just )?" +
        amount +
        " (?:in )?total$",
    ),
  );
  if (amended) return make("set", numeral(amended[2]));
  const conditionalEdit = core.match(
    new RegExp("^(?:make (?:it|that)|go back to) " + amount + "(?: first)?$"),
  );
  if (conditionalEdit) return make("set", numeral(conditionalEdit[1]));
  if (
    new RegExp(
      "^(?:should i get |make it )?" +
        amount +
        "[,]? (?:or |or maybe |maybe )" +
        amount +
        "(?: portions?)?$",
    ).test(core) ||
    /^(?:not sure how many portions|(?:can i |please )?(?:adjust|set|increase|change) the quantity|(?:(?:some|a few) )?more portions|more of the same)$/.test(
      core,
    )
  )
    return make("clarify");
  const explicit = core.match(
    new RegExp("^(?:set |change )?(?:the )?quantity (?:to )?" + amount + "$"),
  );
  if (explicit) return make("set", numeral(explicit[1]));
  if (
    /^(?:undo|undo (?:that|last change|the last edit)|forget (?:the )?(?:previous|last) change)$/.test(
      core,
    )
  )
    return make("undo");
  if (
    /^(?:double (?:it|that|the quantity)|double kar do|twice as many)$/.test(
      core,
    )
  )
    return make("multiply", 2);
  if (
    /^(?:another (?:one|portion)|one extra(?: portion)?|add another(?: one| portion)?|one more(?: of (?:that|the same))?|same again|one more time)$/.test(
      core,
    )
  )
    return make("increase", 1);
  if (/^(?:remove one|one less|one fewer|take one off)$/.test(core))
    return make("decrease", 1);
  const hing = core.match(
    /^(ek|do|teen|chaar) aur(?: add| daal| dal)?(?: kar do| karo| do| dalo)?$/,
  );
  const fixed = core.match(
    /^bas (ek|do|teen|chaar) (?:hi )?(?:rehne|rahne) do$/,
  );
  if (hing || fixed)
    return make(
      hing ? "increase" : "set",
      { ek: 1, do: 2, teen: 3, chaar: 4 }[(hing || fixed)![1]],
    );
  const add = core.match(
    new RegExp(
      "^(?:add |give me |get me )?" +
        amount +
        " (?:more|extra)(?: portions?)?(?: (?:of )?(?:the )?([a-z -]+))?$",
    ),
  );
  if (add) return make("increase", numeral(add[1]), add[2]);
  const delta = core.match(
    new RegExp(
      "^(increase|decrease|reduce)(?: (?:it|that|the quantity))? by " +
        amount +
        "$",
    ),
  );
  if (delta)
    return make(
      delta[1] === "increase" ? "increase" : "decrease",
      numeral(delta[2]),
    );
  const order = core.match(
    new RegExp(
      "^(?:(?:get me|give me|i want|i meant|make (?:it|that)|change it to|set it to|just) )?" +
        amount +
        "(?: ([a-z-]+))?,? (?:not|rather than|instead of) " +
        amount +
        "$",
    ),
  );
  if (order) return make("set", numeral(order[1]), order[2], numeral(order[3]));
  const reverse = core.match(
    new RegExp(
      "^not " + amount + ",? (?:just |make it |i meant )?" + amount + "$",
    ),
  );
  if (reverse)
    return make("set", numeral(reverse[2]), undefined, numeral(reverse[1]));
  if (
    /^(?:(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+) or (?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: more)?|a couple more maybe|make it a few|change (?:the )?(?:amount|quantity)|increase it|reduce it|remove some|maybe (?:one|two|three|four)|add more|add a few|make it more|add some more)$/.test(
      core,
    )
  )
    return make("clarify");
}
type Memory = {
  version: number;
  until: number;
  operation: Plan;
  line?: string;
};
const questions = new Map<string, Memory>(),
  undo = new Map<string, Memory>();
export function forgetEdits(id: string) {
  questions.delete(id);
  undo.delete(id);
}
const prompts = [
  "Please increase how many portions I have",
  "I want to change the quantity of this item",
  "Fewer servings of the same dish",
  "Show me a different dish",
  "How long until my food arrives",
  "Find a cheap meal",
];
let references: Promise<number[][]> | undefined;
// Learned similarity only selects a clarification question. It cannot edit.
async function uncertainEdit(t: string, emit: (x: any) => void) {
  if (
    !semantic ||
    !/\b(portions?|servings?|quantity|amount|fewer|another|more of|bigger helping)\b/.test(
      t,
    ) ||
    /\b(order|find|show|under|below|budget|avoid|without|less spicy|swap|replace|plan|option|quantity d\d+)\b/.test(
      t,
    )
  )
    return false;
  const start = Date.now();
  try {
    const vectors = await (references ??= encode(prompts).catch((e) => {
      references = undefined;
      throw e;
    }));
    const [v] = await encode([t]);
    const scores = vectors.map((a) =>
      a.reduce((acc, x, i) => acc + x * v[i], 0),
    );
    const best = Math.max(...scores.slice(0, 3)),
      margin = best - Math.max(...scores.slice(3));
    emit({
      inference: "MiniLM portion intent",
      ok: true,
      ms: Date.now() - start,
      similarity: +best.toFixed(3),
      margin: +margin.toFixed(3),
    });
    return best >= 0.43 && margin > 0.06;
  } catch {
    emit({
      inference: "MiniLM portion intent",
      ok: false,
      ms: Date.now() - start,
    });
    return false;
  }
}
export async function portionEdit(
  t: string,
  session: string,
  call: (name: string, args?: any) => Promise<any>,
  emit: (e: any) => void,
  review: () => Promise<string>,
  question: boolean,
) {
  const asked = questions.get(session);
  questions.delete(session);
  let p = plan(t),
    bound: Memory | undefined;
  if (asked && asked.until > Date.now() && !p && !changeLimits(t)) {
    if (asked.operation.operation === "clarify") {
      const answer = t.match(
        new RegExp("^(?:just )?" + amount + "(?: portions?)?(?: please)?$"),
      );
      if (answer) {
        p = { operation: "set", value: numeral(answer[1]) };
        bound = asked;
      }
    } else if (
      /^(?:(?:the )?(?:first|second|third)(?: one)?|[a-z ]{2,38})$/.test(t) &&
      !/\b(yes|no|approve|confirm|order|review|clear|avoid|allerg\w*|without|cancel|track|place|not)\b/.test(
        t,
      )
    ) {
      p = { ...asked.operation, target: t };
      bound = asked;
    }
  }
  if (
    !p &&
    !/^(?:make|set|change|quantity|remove|add|delete|yes|review|confirm|less spicy)\b/.test(
      t,
    ) &&
    (await uncertainEdit(t, emit))
  )
    p = { operation: "clarify" };
  if (!p) return;
  if (p.target && (changeLimits(p.target) || (!p.suffix && changeLimits(t))))
    return;
  const prior = undo.get(session);
  if (p.operation === "undo") {
    if (!prior || prior.until < Date.now())
      return "There is no recent portion change to undo.";
    p = prior.operation;
    bound = prior;
  }
  let cart = await call("view_cart");
  if (cart.split || cart.groupLocked !== undefined)
    return "Please edit shared or split orders from the cart so you can review everyone’s portions.";
  if (!cart.lines.length) return "Which dish should I add first?";
  if (bound && bound.version !== cart.version)
    return "The cart changed. Please specify the item and quantity again.";
  if (p.suffix) {
    const rules = changeLimits(p.suffix);
    if (!rules) return "Which price or ingredient limit should I apply?";
    cart = await call("add_to_cart", {
      operation: "restrict",
      ...rules,
      expected_version: cart.version,
    });
    if (cart.hold) return "Checkout paused. " + cart.hold.message;
  }
  const index = p.target?.match(
    /^(?:the )?(first|second|third)(?: one)?$/,
  )?.[1];
  const line = index
    ? cart.lines[["first", "second", "third"].indexOf(index)]
    : p.target
      ? findLine(cart.lines, p.target)
      : cart.lines.length === 1
        ? cart.lines[0]
        : undefined;
  const clarify = async (message: string, next: Plan) => {
    await call("add_to_cart", {
      operation: "dismiss_preview",
      expected_version: cart.version,
    });
    emit({ decision: "clarify" });
    questions.set(session, {
      version: cart.version,
      until: Date.now() + 120000,
      operation: next,
    });
    return message;
  };
  if (question || p.operation === "clarify" || p.value == null)
    return clarify(
      "How many portions should the cart contain in total for that item?",
      { operation: "clarify" },
    );
  if (!line)
    return clarify(
      "Which cart item should I change? " +
        cart.lines.map((l) => l.name).join(" · "),
      { ...p, target: undefined, suffix: undefined },
    );
  const n =
    p.operation === "increase"
      ? line.quantity + p.value
      : p.operation === "decrease"
        ? line.quantity - p.value
        : p.operation === "multiply"
          ? line.quantity * p.value
          : p.value;
  if (p.statedTotal != null && p.statedTotal !== n)
    return clarify(
      "Those counts disagree. How many portions should I keep in total?",
      { operation: "clarify" },
    );
  if (n < 0 || n > 100)
    return clarify("How many portions should I keep (0–100)?", {
      operation: "clarify",
    });
  emit({
    intent: {
      ...editIntent("quantity", n, line.name, {}),
      operation: p.operation,
      previousQuantity: line.quantity,
      rejectedQuantity: p.rejected,
    },
  });
  const changed = await call("add_to_cart", {
    operation: n ? "set" : "remove",
    quantity: n || 1,
    dish_id: line.id,
    expected_version: cart.version,
  });
  undo.delete(session);
  if (n)
    undo.set(session, {
      version: changed.version,
      until: Date.now() + 120000,
      operation: { operation: "set", value: line.quantity, target: line.id },
    });
  if (changed.hold) return "Checkout paused. " + changed.hold.message;
  return n
    ? await review()
    : "Removed the last portion. Review the cart before ordering.";
}
