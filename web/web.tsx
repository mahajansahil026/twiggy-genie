import { Checks } from "./Checks.js";
import { SessionReport, Experiments } from "./SessionReport.js";
import { MealCards, Breakdown, Reliability } from "./MealCards.js";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUp,
  Volume2,
  VolumeX,
  ShoppingBag,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  Plus,
  Minus,
  Clock,
  Star,
  Users,
  Check,
  X,
  History,
  Plug,
} from "lucide-react";
import {
  Brand,
  Landing,
  Ideas,
  How,
  VoiceInput,
  Shares,
  Journey,
} from "./Experience.js";
import "./style.css";
import "./premium.css";
const initial = {
  city: "Bengaluru",
  diet: "veg",
  budget: 500,
  allergens: [],
  address: "City centre",
};
const diets = ["veg", "jain", "eggetarian", "nonveg"];
const allergens = [
  "peanut",
  "dairy",
  "egg",
  "gluten",
  "shellfish",
  "soy",
  "tree_nut",
];
const invite = location.hash.slice(1);
async function api(
  path: string,
  data?: any,
  method?: string,
  signal?: AbortSignal,
) {
  const r = await fetch(path, {
    signal,
    method: method || (data ? "POST" : "GET"),
    headers: {
      Authorization: "Bearer " + localStorage.token,
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!r.ok) {
    if (r.status === 401 && localStorage.token) {
      localStorage.removeItem("token");
      location.reload();
    }
    throw Error(
      (await r.json().catch(() => ({}))).error ||
        "Request failed. Please retry.",
    );
  }
  return r;
}
async function json(path: string, data?: any, method?: string) {
  return (await api(path, data, method)).json();
}
async function lines(r: Response, cb: (x: any) => void) {
  const stream = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  let tail = "";
  while (true) {
    const { value, done } = await stream.read();
    if (done) break;
    const parts = (tail + value).split("\n");
    tail = parts.pop()!;
    for (const p of parts)
      if (p.trim() && !p.startsWith(":"))
        cb(JSON.parse(p.replace(/^data: /, "")));
  }
}
function Report() {
  const [tab, select] = useState("Results");
  const [result, set] = useState<any>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    json("/api/report")
      .then((data) => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (result === undefined)
    return <p role="status">Loading the recorded evaluation…</p>;
  if (!result?.summary)
    return (
      <p>
        Report unavailable.{" "}
        <button
          onClick={() => {
            set(undefined);
            retry((n) => n + 1);
          }}
        >
          Retry
        </button>
      </p>
    );
  const s = result.summary;
  return (
    <>
      <div className="report-tabs" role="group" aria-label="Evaluation views">
        {["Results", "Activity", "Experiments"].map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => select(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === "Activity" ? (
        <SessionReport
          fetchData={async (clear) => {
            if (clear) await json("/api/traces", undefined, "DELETE");
            return json("/api/traces");
          }}
        />
      ) : tab === "Experiments" ? (
        <Experiments
          data={result.experiments}
          phase8={result.phase8}
          phase9={result.phase9}
          phase10={result.phase10}
        />
      ) : (
        <>
          <small>Recorded evaluation · {result.source}</small>
          {result.revision && <small> · Tested build {result.revision}</small>}
          {result.runningRevision &&
            result.runningRevision !== result.revision && (
              <p>
                <small>Current deployment · {result.runningRevision}</small>
              </p>
            )}
          <h3>
            {s.passed}/{s.attempted} passed · {s.mode}
          </h3>
          <p>
            {s.violations} detected violations · {s.meanCalls} calls per case ·{" "}
            {Math.round(s.meanMs)} ms average · {s.p95Ms} ms p95 ·{" "}
            {s.costUSD == null
              ? "Cost unavailable"
              : "USD " + s.costUSD + " API cost"}
          </p>
          {result.checkout && (
            <section className="reliability" aria-label="Checkout checks">
              <b>Checkout checks</b>
              <p>
                Separate tests of explicit approval, saved restrictions and
                replacements.
              </p>
              <details>
                <summary>
                  {result.checkout.passed}/{result.checkout.attempted} passed ·
                  View checks
                </summary>
                {result.checkout.results.map((x: any) => (
                  <div className="row" key={x.name}>
                    <span>{x.name}</span>
                    <b>{x.passed ? "Pass" : "Fail"}</b>
                  </div>
                ))}
              </details>
            </section>
          )}
          <Reliability data={result.repeated} extended={result.extended} />
          {result.diagnostics?.length > 0 && (
            <section className="reliability">
              <b>Why five requests stayed incomplete</b>
              <p>
                No matching listings existed in the requested cities. Each test
                checks both catalogue formats and then tries an explicitly
                selected alternative and a separate profile where the dish
                exists. Both results stay outside the original score.
              </p>
              {result.diagnostics.map((r: any) => (
                <details className="line" key={r.id}>
                  <summary>
                    Case {r.id} · {r.city} · {r.exactListings} of{" "}
                    {r.localRecords} matching
                  </summary>
                  <p>{r.text}</p>
                  <p>{r.originalReply}</p>
                  <p>
                    <b>Alternative</b> ·{" "}
                    {r.adjustment === "None" ? "Same limits" : r.adjustment} ·{" "}
                    {r.fallback.quantity} × {r.fallback.name} · ₹
                    {r.fallback.total}
                  </p>
                  <p>
                    <b>Separate test</b> · {r.control.city} · ₹{r.control.cap}{" "}
                    cap · {r.control.quantity} × {r.control.dish} · ₹
                    {r.control.total} ·{" "}
                    {r.control.approvals === 2
                      ? "two approvals"
                      : "one approval"}
                  </p>
                </details>
              ))}
            </section>
          )}
          {result.rows.map((r: any) => (
            <details className="line" key={r.id}>
              <summary>
                Case {r.id} · {r.success ? "Pass" : "Incomplete"} · {r.ms} ms
              </summary>
              <p>{r.reason || r.error}</p>
              {r.turns.map((t: string, i: number) => (
                <p key={i}>{t}</p>
              ))}
            </details>
          ))}
        </>
      )}
    </>
  );
}
function GroupResults({ plans }: { plans: any[] }) {
  return (
    <section className="group-results" aria-label="Shared meal comparisons">
      {plans.map((x, i) => (
        <div className="order" key={i}>
          <small>{x.labels.join(" · ")}</small>
          <b>
            {x.restaurant} · ₹{x.total}
          </b>
          <p>
            {x.eta} min · ★ {x.rating} average · ₹{x.remaining} left
          </p>
          {x.lines.map((l, j) => (
            <p key={j}>
              {j ? "Guest " + j : "You"} · {l.name} · ₹{l.price}
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}
function Planner({ budget }: { budget: number }) {
  const [cap, setCap] = useState(budget),
    [minutes, setMinutes] = useState(45),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [friends, set] = useState<any[]>([
      { diet: "veg", budget: 300, allergens: [] },
    ]),
    [plans, show] = useState<any>();
  const update = (i: number, patch: any) => {
    show(null);
    set(friends.map((f, j) => (i === j ? { ...f, ...patch } : f)));
  };
  return (
    <details>
      <summary>Find one restaurant for everyone</summary>
      <p>Your profile applies to every dish. Add each guest’s limits below.</p>
      <fieldset disabled={busy} className="group-fields">
        <div className="pair">
          <label>
            Group budget ₹
            <input
              type="number"
              min="1"
              max={budget}
              value={cap}
              onChange={(e) => {
                show(null);
                setCap(+e.target.value);
              }}
            />
          </label>
          <label>
            Max minutes
            <input
              type="number"
              min="1"
              value={minutes}
              onChange={(e) => {
                show(null);
                setMinutes(+e.target.value);
              }}
            />
          </label>
        </div>
        <small>
          One portion each. Compare a new meal without changing this cart.
        </small>
        {friends.map((f, i) => (
          <div key={i} className="line">
            Guest {i + 1}
            <div className="pair">
              <select
                aria-label={"Guest " + (i + 1) + " diet"}
                value={f.diet}
                onChange={(e) => update(i, { diet: e.target.value })}
              >
                {diets.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                aria-label={"Guest " + (i + 1) + " budget"}
                value={f.budget}
                onChange={(e) => update(i, { budget: +e.target.value })}
              />
            </div>
            <div className="chips">
              <label>
                <input
                  type="checkbox"
                  checked={!!f.chicken}
                  onChange={(e) => update(i, { chicken: e.target.checked })}
                />
                Chicken required
              </label>
              {allergens.map((x) => (
                <label key={x}>
                  <input
                    type="checkbox"
                    checked={f.allergens.includes(x)}
                    onChange={(e) =>
                      update(i, {
                        allergens: e.target.checked
                          ? [...f.allergens, x]
                          : f.allergens.filter((y) => y !== x),
                      })
                    }
                  />
                  {x}
                </label>
              ))}
            </div>
          </div>
        ))}
        {friends.length > 1 && (
          <button
            type="button"
            onClick={() => {
              show(null);
              set(friends.slice(0, -1));
            }}
          >
            Remove last guest
          </button>
        )}
        <button
          disabled={friends.length >= 7}
          onClick={() => {
            show(null);
            set([...friends, { diet: "veg", budget: 300, allergens: [] }]);
          }}
        >
          Add guest
        </button>
        <button
          disabled={
            busy ||
            cap <= 0 ||
            minutes <= 0 ||
            cap > budget ||
            friends.some((f) => f.budget < 1)
          }
          onClick={async () => {
            setBusy(true);
            show(null);
            setError("");
            try {
              show(
                await json("/api/group-plan", {
                  friends,
                  max_price: cap,
                  max_eta_minutes: minutes,
                }),
              );
            } catch {
              setError(
                "Check the active cart restrictions and guest limits, then try again.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Comparing…" : "Compare"}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {plans?.length === 0 && (
        <p>
          No shared meal fits every limit. Your host profile applies to all
          dishes.
        </p>
      )}
      {plans?.length > 0 && <GroupResults plans={plans} />}
    </details>
  );
}
function WeatherChoice({
  city,
  send,
}: {
  city: string;
  send: (s: string) => void;
}) {
  const [choice, set] = useState<any>(null);
  const coords = {
    Bengaluru: [12.97, 77.59],
    Delhi: [28.61, 77.21],
    Pune: [18.52, 73.86],
    Hyderabad: [17.39, 78.49],
    Chennai: [13.08, 80.27],
    Mumbai: [19.08, 72.88],
  };
  async function load() {
    set({ loading: true });
    try {
      const [lat, lng] = coords[city];
      const r = await fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=" +
          lat +
          "&longitude=" +
          lng +
          "&current=temperature_2m,precipitation",
        { referrerPolicy: "no-referrer", signal: AbortSignal.timeout(5500) },
      );
      if (!r.ok) throw Error();
      const { current } = await r.json();
      if (
        !Number.isFinite(current.temperature_2m) ||
        !Number.isFinite(current.precipitation)
      )
        throw Error();
      const rain = current.precipitation > 0;
      const dish = rain
        ? "Pav Bhaji"
        : current.temperature_2m >= 30
          ? "Salad"
          : current.temperature_2m <= 19
            ? "Khichdi"
            : "Dosa";
      set({
        dish,
        reason: current.temperature_2m + "°C" + (rain ? " · Rain" : ""),
      });
    } catch {
      set({ error: true });
    }
  }
  return (
    <div style={{ margin: "18px 0" }}>
      {choice?.dish ? (
        <button onClick={() => send("find " + choice.dish)}>
          {choice.reason} · Explore {choice.dish}
        </button>
      ) : (
        <button disabled={choice?.loading} onClick={load}>
          {choice?.loading
            ? "Checking weather…"
            : choice?.error
              ? "Weather unavailable · retry"
              : "Suggest a meal for today’s weather"}
        </button>
      )}
      <br />
      <small>
        Uses {city} city centre ·{" "}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>
      </small>
    </div>
  );
}
function App() {
  const [me, setMe] = useState<any>(null),
    [config, setConfig] = useState<any>({ cities: [] }),
    [messages, setMessages] = useState<any[]>([]),
    [busy, setBusy] = useState(false),
    [input, setInput] = useState(""),
    [modal, setModal] = useState(""),
    [notice, setNotice] = useState(""),
    [voice, setVoice] = useState(false),
    [language, setLanguage] = useState(
      localStorage.language === "hi-IN" ? "hi-IN" : "en-IN",
    ),
    [dictated, setDictated] = useState(false),
    [alias, setAlias] = useState(""),
    [joining, setJoining] = useState(false),
    [link, setLink] = useState(""),
    [mobile, setMobile] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDialogElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const hi = language === "hi-IN";
  useEffect(() => {
    if (!modal) return;
    const dialog = modalRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [modal]);
  const refresh = async () => setMe(await json("/api/me"));
  const act = async (fn: () => Promise<any>) => {
    try {
      setNotice("");
      await fn();
    } catch (e: any) {
      const errors: Record<string, string> = {
        GROUP_LOCKED:
          "The host is reviewing the order. Ask them to reopen the cart.",
        HOST_CART_CONFLICT:
          "The host’s restaurant, budget or food restrictions rule out this dish.",
        BUDGET_EXCEEDED: "This would exceed your budget.",
        NAME_TAKEN: "Choose a different guest name.",
        GROUP_FULL: "This group already has seven guests.",
        MEAL_IN_PROGRESS: "The host has a split meal in progress.",
        DIET_CONFLICT:
          "Your diet conflicts with the current cart. Remove the affected items first.",
        ALLERGEN_CONFLICT:
          "This conflicts with the current cart. Check the allergen tags first.",
      };
      setNotice(errors[e.message] || e.message);
    }
  };
  useEffect(() => {
    act(async () => {
      setConfig(await json("/health"));
      if (localStorage.token) await refresh();
    });
  }, []);
  useEffect(() => {
    if (!me) return;
    let stream: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      stream?.abort();
      clearTimeout(timer);
    };
    const resume = () => {
      stop();
      if (document.hidden) return;
      stream = new AbortController();
      void watch(stream.signal);
    };
    async function watch(signal: AbortSignal) {
      if (signal.aborted) return;
      const poll = location.hostname.endsWith(".trycloudflare.com");
      const merge = (x: any) => {
        if (signal.aborted) return;
        setMe((m: any) =>
          !m || x.cart.version < m.cart.version ? m : { ...m, ...x },
        );
      };
      try {
        if (poll) {
          const snapshot = await api("/api/me", undefined, undefined, signal);
          merge(await snapshot.json());
        } else
          await lines(
            await api("/api/events", undefined, undefined, signal),
            merge,
          );
      } catch {}
      if (!signal.aborted)
        timer = setTimeout(() => watch(signal), poll ? 4000 : 2500);
    }
    document.addEventListener("visibilitychange", resume);
    resume();
    return () => {
      document.removeEventListener("visibilitychange", resume);
      stop();
    };
  }, [!!me]);
  useEffect(() => {
    const target = bottom.current?.previousElementSibling;
    const container = bottom.current?.parentElement;
    if (!target || !container || !messages.length) return;
    const article = container.querySelector("article:last-of-type");
    if (article)
      container.scrollTop +=
        article.getBoundingClientRect().top -
        container.getBoundingClientRect().top -
        8;
  }, [messages, busy]);
  function open(m: string) {
    setNotice("");
    setLink("");
    setModal(m);
  }
  async function auth(kind: string, p: any) {
    const result = await json("/api/" + kind, p);
    if (result.token) localStorage.token = result.token;
    await refresh();
    open("");
  }
  const send = (text: string, label?: string) =>
    act(async () => {
      if (!text.trim() || busy) return;
      setInput("");
      setDictated(false);
      setBusy(true);
      setMobile(false);
      const change = text.match(/^quantity (D\d{4}) (\d+)$/);
      const target =
        change && me.cart.lines.find((d: any) => d.id === change[1]);
      const user =
        label ??
        (target
          ? change![2] === "0"
            ? "Remove " + target.name
            : "Set " + target.name + " to " + change![2]
          : text);
      const msg: any = { user, tools: [], answer: "" };
      const update = () =>
        setMessages((old) => [...old.slice(0, -1), { ...msg }]);
      setMessages((old) => [...old, msg]);
      let complete = false;
      try {
        await lines(
          await api("/api/chat", {
            message: text,
            guestSearch: !!invite,
            language,
            expectedPreview: messages.at(-1)?.preview
              ? messages.at(-1).freshness
              : null,
          }),
          (x) => {
            if (x.done) complete = true;
            if (x.tool) msg.tools.push(x);
            if (x.verification) msg.verification = x.verification;
            if (x.estimate) msg.estimate = x.estimate;
            if (x.intent?.action) msg.intent = x.intent;
            if (x.inference) (msg.models ??= []).push(x);
            if (x.text) msg.answer += x.text;
            if (x.actions) msg.actions = x.actions;
            if (x.refinements) msg.refinements = x.refinements;
            if (x.criteria) msg.criteria = x.criteria;
            if (x.breakdown) msg.breakdown = x.breakdown;
            if (x.groups) msg.groups = x.groups;
            if (x.meals) msg.meals = x.meals;
            if (x.dishes) {
              msg.dishes = x.dishes;
              msg.swap = x.swap;
              msg.alternatives = x.alternatives;
            }
            if (x.preview) {
              msg.preview = true;
              msg.freshness = x.freshness;
            }
            update();
          },
        );
        if (!complete || !msg.answer) throw Error("Reply interrupted.");
        if (voice && window.speechSynthesis) {
          try {
            const speech = new SpeechSynthesisUtterance(msg.answer);
            speech.lang = /[\u0900-\u097f]/.test(msg.answer)
              ? "hi-IN"
              : "en-IN";
            speechSynthesis.cancel();
            speechSynthesis.speak(speech);
          } catch {
            setNotice("Readback unavailable. The reply is shown in chat.");
          }
        }
        await refresh();
      } catch (e) {
        msg.verification = msg.estimate = undefined;
        msg.preview = false;
        msg.dishes = msg.actions = msg.meals = msg.refinements = undefined;
        msg.answer =
          "I couldn’t verify the result. Check your cart and Orders before retrying.";
        update();
        await refresh().catch(() => {});
        throw e;
      } finally {
        setBusy(false);
      }
    });
  const demo = (prompt?: string) =>
    act(async () => {
      if (busy) return;
      setBusy(true);
      try {
        await auth("eval/token", initial);
        if (prompt) await send(prompt);
      } finally {
        setBusy(false);
      }
    });
  const rateDish = (vote: string, id?: string) =>
    act(async () => {
      await json("/api/taste", { vote, id });
      await refresh();
    });
  const p = me?.profile || initial,
    c = me?.cart,
    o = me?.orders[0],
    usual = me?.orders.find(
      (x: any) =>
        x.placed > (me.tasteSince ?? 0) &&
        x.status === "DELIVERED" &&
        !x.shares &&
        !x.split,
    );
  const profileForm = (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        act(() =>
          auth(modal, {
            ...Object.fromEntries(f),
            budget: Number(f.get("budget")),
            allergens: f.getAll("allergens"),
            ...(f.get("lat") && f.get("lng")
              ? { lat: +String(f.get("lat")), lng: +String(f.get("lng")) }
              : { lat: undefined, lng: undefined }),
          }),
        );
      }}
    >
      {modal !== "profile" && (
        <>
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Password
            <input type="password" name="password" required minLength={8} />
          </label>
        </>
      )}
      {modal !== "login" && (
        <>
          <div className="pair">
            <label>
              City
              <select name="city" defaultValue={p.city}>
                {config.cities.map((x: string) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Diet
              <select name="diet" defaultValue={p.diet}>
                {diets.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Delivery address
            <input name="address" defaultValue={p.address} />
          </label>
          <details>
            <summary>Coordinates for a precise location</summary>
            <div className="pair">
              {["lat", "lng"].map((x) => (
                <input
                  key={x}
                  type="number"
                  name={x}
                  step="any"
                  placeholder={x}
                  defaultValue={p[x]}
                />
              ))}
            </div>
          </details>
          <label>
            Budget in ₹
            <input
              type="number"
              min="1"
              name="budget"
              required
              defaultValue={p.budget}
            />
          </label>
          <div>Exclude listed allergens</div>
          <div className="chips">
            {allergens.map((x) => (
              <label key={x}>
                <input
                  type="checkbox"
                  name="allergens"
                  value={x}
                  defaultChecked={p.allergens.includes(x)}
                />
                {x.replace("_", " ")}
              </label>
            ))}
          </div>
          <small>
            Catalogue tags cannot guarantee absence of cross-contact. ETA uses
            the city average unless coordinates are set.
          </small>
          {me && (
            <details className="taste-controls">
              <summary>
                Recommendation memory · {me.ratings?.length || 0} ratings
              </summary>
              <small>
                Choose Favourite or Less often on a suggestion. Recommend for me
                uses those choices and recent personal deliveries. Changes here
                save immediately.
              </small>
              {me.ratings?.map((r) => (
                <div key={r.id}>
                  <span>
                    {r.name} · {r.vote === "like" ? "Favourite" : "Less often"}
                  </span>
                  <button
                    type="button"
                    onClick={() => rateDish("remove", r.id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <small>
                Reset forgets ratings and excludes earlier orders from
                suggestions and your usual. Receipts stay in Orders.
              </small>
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      "Forget ratings and stop using earlier orders?",
                    )
                  )
                    rateDish("reset");
                }}
              >
                Reset recommendation memory
              </button>
              {me.tasteSince > 0 && (
                <small>
                  Using orders after {new Date(me.tasteSince).toLocaleString()}
                </small>
              )}
            </details>
          )}
        </>
      )}
      <button className="primary">
        {modal === "login"
          ? "Sign in"
          : modal === "profile"
            ? "Save preferences"
            : "Create account"}
      </button>
      {me && (
        <button
          type="button"
          onClick={() =>
            act(async () => {
              await json("/api/logout", {});
              localStorage.removeItem("token");
              location.reload();
            })
          }
        >
          Log out
        </button>
      )}
    </form>
  );
  const orderCard = (x: any) => (
    <div key={x.order_id} className="order">
      <b>{x.status.replaceAll("_", " ")}</b> · ₹{x.total}
      <p>{x.lines.map((d: any) => d.quantity + " × " + d.name).join(", ")}</p>
      <small>#{x.order_id}</small>
      <Journey order={x} />
      <Shares cart={x} />
      {["PLACED", "ACCEPTED"].includes(x.status) && (
        <button
          onClick={() =>
            act(async () => {
              await json("/api/tools/cancel_order", { order_id: x.order_id });
              await refresh();
            })
          }
        >
          Cancel order
        </button>
      )}
    </div>
  );
  return (
    <>
      <header className={me ? "session" : "front"}>
        <Brand />
        {me ? (
          <>
            <button onClick={() => open("profile")}>
              <MapPin />
              {p.city}
            </button>
            <nav>
              <button
                title="Evaluation report"
                onClick={() => open("evaluations")}
              >
                Eval
              </button>
              <button title="Orders" onClick={() => open("orders")}>
                <History /> <span>Orders</span>
              </button>
              <button title="Connect MCP" onClick={() => open("connect")}>
                <Plug />
                <span>Connect</span>
              </button>
              <button title="Profile" onClick={() => open("profile")}>
                <SlidersHorizontal />
              </button>
              <button
                className="mobile"
                aria-label="Toggle cart"
                aria-expanded={mobile}
                onClick={() => setMobile(!mobile)}
              >
                <ShoppingBag />
                {c.lines.reduce((n: number, d: any) => n + d.quantity, 0)}
              </button>
            </nav>
          </>
        ) : (
          <nav>
            <button onClick={() => open("how it works")}>How it works</button>
            <button className="signin" onClick={() => open("login")}>
              Sign in
            </button>
          </nav>
        )}
      </header>
      {!me ? (
        <Landing
          demo={demo}
          busy={busy}
          create={() => open("signup")}
          invited={!!invite}
        />
      ) : (
        <main>
          <section className="chat">
            {invite && (
              <div className="invite">
                <Users />
                <span>Guest mode · + adds one portion to the host’s cart</span>
                <input
                  aria-label="Guest name"
                  placeholder="Your name"
                  maxLength={22}
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                />
                <a href="/" onClick={() => location.replace("/")}>
                  Leave
                </a>
              </div>
            )}
            <div className="scroll">
              {!messages.length ? (
                <div className="intro">
                  <div className="eyebrow">
                    <Sparkles />
                    {hi ? "आपका फ़ूड असिस्टेंट" : "Your food assistant"}
                  </div>
                  <h1>
                    {hi ? "आज क्या " : "What sounds "}
                    <em>{hi ? "खाएँगे?" : "good?"}</em>
                  </h1>
                  <p>
                    {hi
                      ? "अपनी पसंद और बजट बताएं या नीचे से चुनें।"
                      : "Ask for a dish, add a budget, or start with an idea."}
                  </p>
                  <Ideas pick={send} disabled={busy} />
                  <WeatherChoice key={p.city} city={p.city} send={send} />
                  {!invite && (
                    <button
                      className="taste-pick"
                      disabled={busy}
                      onClick={() => send("Recommend for me")}
                    >
                      <Sparkles size={16} /> Recommend for me
                      <small>Use my delivered orders</small>
                    </button>
                  )}
                  {usual && (
                    <button onClick={() => send("find my usual")}>
                      Find my usual · {usual.lines[0].name}
                    </button>
                  )}
                </div>
              ) : (
                messages.map((m, i) => (
                  <article key={i}>
                    <div className="user">{m.user}</div>
                    <div className="speaker">
                      <Sparkles />
                      Genie
                    </div>
                    <details>
                      <summary>
                        {m.tools.length}{" "}
                        {m.tools.length === 1 ? "tool call" : "tool calls"}
                        {m.models?.length ? " · AI details" : ""}
                      </summary>
                      {m.intent && (
                        <small className="parsed-intent">
                          {[
                            m.intent.action === "order"
                              ? "Order request"
                              : m.intent.action === "query"
                                ? "Browsing"
                                : ((
                                    {
                                      restrict: "Updated limits",
                                      quantity: "Quantity edit",
                                      replace: "Proposed swap",
                                    } as Record<string, string>
                                  )[m.intent.action] ?? "Intent unclear"),
                            (
                              {
                                hindi: "Hindi intent classifier",
                                explicit: "Explicit wording",
                                agreement: "MiniLM and FLAN-T5 agree",
                                encoder: "MiniLM estimate",
                                decoder: "FLAN-T5 estimate",
                                abstain: "No model decision",
                              } as Record<string, string>
                            )[m.intent.source],
                            m.intent.dish,
                            m.intent.operation &&
                              m.intent.operation +
                                " from " +
                                m.intent.previousQuantity,
                            m.intent.rejectedQuantity != null &&
                              "Rejected count " + m.intent.rejectedQuantity,
                            m.intent.quantity != null &&
                              m.intent.quantity +
                                (m.intent.quantity === 1
                                  ? " portion"
                                  : " portions"),
                            m.intent.cap && "Up to ₹" + m.intent.cap,
                            m.intent.budget?.inclusive === false &&
                              "Strictly below ₹" + m.intent.budget.amount,
                            m.intent.unverified && "Unverified restriction",
                            m.intent.minutes &&
                              "Within " + m.intent.minutes + " min",
                            m.intent.diet,
                            ...m.intent.exclusions.map(
                              (tag: string) => "No " + tag,
                            ),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                          <br />
                        </small>
                      )}
                      {m.models?.map((x: any, j: number) => (
                        <small key={j}>
                          {x.inference} · {x.ms} ms{" "}
                          {x.ok
                            ? x.inference === "MiniLM dish"
                              ? " · " +
                                (x.suggestion ?? "Uncertain") +
                                " · similarity " +
                                x.similarity +
                                " · " +
                                x.level +
                                " · gap " +
                                x.margin
                              : x.inference === "FLAN-T5 choice" ||
                                  x.inference === "FLAN-T5 intent"
                                ? " · " + (x.suggestion ?? "No supported label")
                                : x.inference === "MiniLM preference"
                                  ? (x.sort
                                      ? " · " + x.sort
                                      : " · Ask for preference") +
                                    " · similarity " +
                                    x.similarity
                                  : x.focus
                                    ? " · Ranked by “" + x.focus + "”"
                                    : " · Ran"
                            : " · Unavailable, using local fallback"}
                          <br />
                        </small>
                      ))}
                      {m.tools.map((x: any, j: number) => (
                        <small key={j}>
                          {x.ok ? "✓" : "×"} {x.tool} · {x.ms} ms
                          <br />
                        </small>
                      ))}
                    </details>
                    <p className="response" aria-live={busy ? "off" : "polite"}>
                      {m.answer || (hi ? "देख रहा हूँ…" : "Checking…")}
                    </p>
                    <Checks snapshot={m.verification} estimate={m.estimate} />
                    {m.groups?.length > 0 && <GroupResults plans={m.groups} />}
                    {m.criteria && (
                      <div className="limits">
                        <span>{m.criteria.city}</span>
                        <span>₹{m.criteria.cap} limit</span>
                        {m.criteria.minutes && (
                          <span>Within {m.criteria.minutes} min</span>
                        )}
                        <span>
                          {m.criteria.quantity}{" "}
                          {m.criteria.quantity === 1 ? "portion" : "portions"}
                        </span>
                      </div>
                    )}
                    {m.refinements &&
                      !m.preview &&
                      i === messages.length - 1 &&
                      !busy && (
                        <div className="refine">
                          {m.refinements.map((x) => (
                            <button key={x} onClick={() => send(x)}>
                              {x}
                            </button>
                          ))}
                        </div>
                      )}
                    {m.breakdown && <Breakdown data={m.breakdown} />}
                    {m.meals && (
                      <MealCards
                        meals={m.meals}
                        disabled={busy || i !== messages.length - 1}
                        send={send}
                      />
                    )}
                    {m.alternatives && <b>Alternatives · different dishes</b>}
                    {!m.preview &&
                      m.dishes?.map((d: any, number: number) => (
                        <div className="dish" key={d.id}>
                          <span className="rank">{number + 1}</span>
                          <div>
                            <b>
                              {d.quantity > 1 ? d.quantity + " × " : ""}
                              {d.name}
                            </b>
                            <small>
                              {d.reason && (
                                <span className="reason">{d.reason}</span>
                              )}
                              {d.restaurant} · {d.veg_type} · spice{" "}
                              {d.spice_level}/5
                            </small>
                            <small>
                              <Star />
                              {d.rating} · {d.prep_minutes} + {d.travel} min ·{" "}
                              {d.allergens.join(", ") || "No listed allergens"}
                            </small>
                            {!invite &&
                              !m.swap &&
                              i === messages.length - 1 && (
                                <div className="taste-actions">
                                  {["like", "less"].map((v) => {
                                    const selected =
                                      me.ratings?.some(
                                        (r) =>
                                          r.name === d.name.split(" (")[0] &&
                                          r.vote === v,
                                      ) ?? false;
                                    return (
                                      <button
                                        key={v}
                                        disabled={busy}
                                        aria-pressed={selected}
                                        onClick={() =>
                                          rateDish(
                                            selected ? "remove" : v,
                                            d.id,
                                          )
                                        }
                                      >
                                        {v === "like"
                                          ? "Favourite"
                                          : "Less often"}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                          </div>
                          <strong>
                            {m.swap ? (
                              <>
                                Cart ₹{d.cart_total}
                                <small>{d.cart_eta} min</small>
                              </>
                            ) : (
                              <>₹{d.total ?? d.price}</>
                            )}
                          </strong>
                          <button
                            title={(m.swap ? "Swap for " : "Add ") + d.name}
                            disabled={
                              busy ||
                              joining ||
                              i !== messages.length - 1 ||
                              m.preview
                            }
                            onClick={() =>
                              m.swap
                                ? send("swap " + d.id, "Swap for " + d.name)
                                : invite
                                  ? act(async () => {
                                      setJoining(true);
                                      try {
                                        const info = await json("/api/join", {
                                          code: invite,
                                          dish_id: d.id,
                                          label: alias,
                                        });
                                        setAlias(info.label);
                                        setNotice(
                                          "Added to the host’s cart · " +
                                            info.label +
                                            " · Your total ₹" +
                                            info.total,
                                        );
                                      } finally {
                                        setJoining(false);
                                      }
                                    })
                                  : send(
                                      "add " + d.id,
                                      "Add " +
                                        (d.quantity > 1
                                          ? d.quantity + " × "
                                          : "") +
                                        d.name,
                                    )
                            }
                          >
                            {m.swap ? "Swap" : <Plus />}
                          </button>
                        </div>
                      ))}
                    {m.actions && i === messages.length - 1 && (
                      <div className="actions">
                        {m.actions.map((action) => (
                          <button
                            key={action}
                            disabled={busy}
                            onClick={() => send(action)}
                          >
                            {action}
                          </button>
                        ))}
                      </div>
                    )}
                    {m.preview &&
                      i === messages.length - 1 &&
                      !busy &&
                      (!c.hold &&
                      m.freshness &&
                      m.freshness === me.freshness ? (
                        <div className="actions">
                          <button
                            className="primary"
                            disabled={busy}
                            onClick={() => send("yes")}
                          >
                            <Check />
                            Yes, confirm
                          </button>
                          <button disabled={busy} onClick={() => send("no")}>
                            No
                          </button>
                        </div>
                      ) : (
                        <p role="status">
                          This preview is no longer current. Review your cart
                          again before confirming.
                        </p>
                      ))}
                  </article>
                ))
              )}
              {o && messages.length > 0 && (
                <small aria-live="polite">
                  Latest order · {o.status.replaceAll("_", " ")}
                </small>
              )}
              <div ref={bottom} />
            </div>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
            >
              {dictated && (
                <div className="transcript" role="status">
                  {hi ? "भेजने से पहले जाँचें" : "Edit or send your transcript"}
                  <button
                    type="button"
                    onClick={() => {
                      setInput("");
                      setDictated(false);
                    }}
                  >
                    Discard
                  </button>
                </div>
              )}
              <select
                className="lang"
                aria-label="Voice and chat language"
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  localStorage.language = e.target.value;
                }}
              >
                <option value="en-IN">EN</option>
                <option value="hi-IN">हिंदी</option>
              </select>
              <input
                ref={composer}
                aria-label="Message Genie"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={hi ? "खाना या बजट बताएं…" : "Ask Genie…"}
                maxLength={600}
              />
              <button
                type="button"
                title="Read replies"
                aria-pressed={voice}
                onClick={() => {
                  if (voice) window.speechSynthesis?.cancel();
                  setVoice(!voice);
                }}
              >
                {voice ? <Volume2 /> : <VolumeX />}
              </button>
              <VoiceInput
                key={language}
                language={language}
                busy={busy}
                notice={setNotice}
                transcribe={(text) => {
                  setInput(text);
                  setDictated(true);
                  composer.current?.focus();
                }}
              />
              <button aria-label="Send" disabled={busy} className="primary">
                <ArrowUp />
              </button>
            </form>
            <small className="foot">
              {config.mode} ·{" "}
              {location.hostname.endsWith(".trycloudflare.com") &&
                "Temporary demo · Use test data only · "}
              Simulated orders · Check allergen tags before ordering
            </small>
          </section>
          <aside className={mobile ? "shown" : ""}>
            <div className="row">
              <h2>
                <ShoppingBag /> Your cart
              </h2>
              <button title="Group order" onClick={() => open("share")}>
                <Users />
                <span>Group</span>
              </button>
            </div>
            <button onClick={() => open("profile")}>
              Profile · {p.diet} · ₹{p.budget} limit{" "}
              {p.allergens.map((x: string) => " · no " + x)}
            </button>
            {invite && (
              <p>
                Group invite active. Use + to add to the host’s cart.{" "}
                <a href="/" onClick={() => location.replace("/")}>
                  Leave
                </a>
              </p>
            )}
            <Shares cart={c} />
            {c.groupLocked && (
              <button
                onClick={() =>
                  act(async () => {
                    await json("/api/group/reopen", {});
                    await refresh();
                  })
                }
              >
                Reopen guest edits
              </button>
            )}
            {!c.lines.length ? (
              <div className="empty">
                <ShoppingBag />
                <p>Your cart is empty</p>
                {c.retained_limits ? (
                  <>
                    {c.hold && (
                      <p role="alert" className="checkout-hold">
                        {c.hold.message}
                      </p>
                    )}
                    <small>
                      Limits kept for your next dish · ₹{c.limits.cap} ·{" "}
                      {c.limits.diet}
                      {c.limits.minutes
                        ? " · within " + c.limits.minutes + " min"
                        : ""}
                      {c.limits.excludes.map(
                        (x: string) => " · no " + x.replaceAll("_", " "),
                      )}
                    </small>
                    <button disabled={busy} onClick={() => send("clear cart")}>
                      Reset order limits
                    </button>
                  </>
                ) : (
                  <small>Choose a dish to get started.</small>
                )}
                <div className="promise">
                  <Check />
                  You review every order before it’s placed.
                </div>
              </div>
            ) : (
              <>
                {c.hold && (
                  <section role="alert" className="checkout-hold">
                    <b>Checkout paused</b>
                    <p>{c.hold.message}</p>
                  </section>
                )}
                {c.lines.map((d: any) => (
                  <div className="line" key={d.id}>
                    <b>{d.name}</b>
                    {c.hold?.can_replace && (
                      <button
                        type="button"
                        className="replacement-action"
                        disabled={busy}
                        onClick={() =>
                          send(
                            "find a replacement",
                            "Find a replacement for " + d.name,
                          )
                        }
                      >
                        Find a replacement
                      </button>
                    )}
                    {c.hold?.dish_ids.includes(d.id) && (
                      <button
                        type="button"
                        className="resolve-line"
                        disabled={busy}
                        onClick={() => send("quantity " + d.id + " 0")}
                      >
                        Remove from cart
                      </button>
                    )}
                    <div className="row">
                      <button
                        disabled={busy}
                        aria-label={
                          (d.quantity === 1
                            ? "Remove "
                            : "Decrease quantity for ") + d.name
                        }
                        onClick={() =>
                          send("quantity " + d.id + " " + (d.quantity - 1))
                        }
                      >
                        <Minus />
                      </button>
                      {d.quantity}
                      <button
                        disabled={busy || !!c.hold}
                        aria-label={"Increase quantity for " + d.name}
                        onClick={() =>
                          send("quantity " + d.id + " " + (d.quantity + 1))
                        }
                      >
                        <Plus />
                      </button>
                      <b>₹{d.price * d.quantity}</b>
                    </div>
                  </div>
                ))}
                {c.split && (
                  <div className="order">
                    First order only · Dessert ₹{c.split.total} needs separate
                    approval. Combined ₹{c.split.combined}.
                  </div>
                )}
                <div className="cart-limits" aria-label="Active order limits">
                  <b>Order limit · ₹{c.limits.cap}</b>
                  <small>
                    {c.limits.diet}
                    {c.limits.minutes
                      ? " · within " + c.limits.minutes + " min"
                      : ""}
                    {c.limits.excludes.map(
                      (x: string) => " · no " + x.replaceAll("_", " "),
                    )}
                  </small>
                </div>
                <div className="subtotal">
                  <div className="row">
                    <b>Subtotal</b>
                    <b>₹{c.total}</b>
                  </div>
                  <meter
                    aria-label="Order budget used"
                    min={0}
                    max={c.limits.cap}
                    value={c.split?.combined ?? c.total}
                  />
                </div>
                <p>
                  <Clock /> {c.eta} min estimated · ₹{c.limits.remaining} left
                  {c.split && " after dessert"}
                </p>
                <button
                  className="primary wide"
                  disabled={busy || !!c.hold}
                  onClick={() => send("review")}
                >
                  Review order · ₹{c.total}
                </button>
                <button disabled={busy} onClick={() => send("clear cart")}>
                  Clear cart
                </button>
              </>
            )}
            {o && orderCard(o)}
          </aside>
        </main>
      )}
      {modal && (
        <dialog
          ref={modalRef}
          aria-label={modal}
          className="overlay"
          onCancel={() => open("")}
          onClick={(e) => {
            if (e.target === e.currentTarget) open("");
          }}
        >
          <section
            className={modal === "evaluations" ? "panel report-panel" : "panel"}
          >
            <div className="row">
              <h2>{modal}</h2>
              <button aria-label="Close dialog" onClick={() => open("")}>
                <X />
              </button>
            </div>
            {modal === "how it works" ? (
              <How />
            ) : ["login", "profile", "signup"].includes(modal) ? (
              profileForm
            ) : modal === "orders" ? (
              me.orders.length ? (
                me.orders.map(orderCard)
              ) : (
                "No orders yet"
              )
            ) : modal === "evaluations" ? (
              <Report />
            ) : modal === "share" ? (
              <>
                <Planner budget={p.budget} />
                <p>
                  Friends can add a single portion per click from a matching
                  restaurant. Review locks guest edits. Reopening needs a new
                  approval. Links expire in one hour or when the cart is cleared
                  or ordered.
                </p>
                <button
                  disabled={c.groupLocked}
                  onClick={() =>
                    act(async () => {
                      const info = await json("/api/invite", {});
                      setLink(location.origin + "/#" + info.code);
                      await refresh();
                    })
                  }
                >
                  Create invite
                </button>
                <button
                  onClick={() =>
                    act(async () => {
                      await json("/api/invite", undefined, "DELETE");
                      await refresh();
                      setLink("");
                    })
                  }
                >
                  Revoke all
                </button>
              </>
            ) : (
              <>
                <p>Streamable HTTP · {location.origin}/mcp</p>
                <p>
                  Use a private bearer token with MCP Inspector. Expires in 7
                  days. Anyone holding it can act on your account.
                </p>
                <button
                  onClick={() =>
                    act(async () =>
                      setLink((await json("/api/token", {})).token),
                    )
                  }
                >
                  Generate token
                </button>
                <button
                  onClick={() =>
                    act(async () => {
                      await json("/api/token", undefined, "DELETE");
                      setLink("");
                      setNotice("Other sessions revoked");
                    })
                  }
                >
                  Revoke other sessions
                </button>
              </>
            )}
            {link && (
              <input
                aria-label={modal === "share" ? "Invite URL" : "Access token"}
                readOnly
                value={link}
                onClick={(e) => e.currentTarget.select()}
              />
            )}
            {link && (
              <button
                onClick={() =>
                  act(async () => {
                    await navigator.clipboard.writeText(link);
                    setNotice("Copied");
                  })
                }
              >
                Copy {modal === "share" ? "invite" : "token"}
              </button>
            )}
            {notice && <p role="alert">{notice}</p>}
          </section>
        </dialog>
      )}
      {notice && !modal && (
        <button className="notice" onClick={() => setNotice("")}>
          {notice} <X />
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
