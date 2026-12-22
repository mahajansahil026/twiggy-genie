import { MealCards, Breakdown, Reliability } from "./MealCards.js";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUp,
  Mic,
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
  Utensils,
  Flame,
  Leaf,
  IndianRupee,
} from "lucide-react";
import "./style.css";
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
      if (p.trim()) cb(JSON.parse(p.replace(/^data: /, "")));
  }
}
function Logo() {
  return (
    <div className="logo">
      <span>
        <Utensils size={22} />
      </span>
      Twiggy <em>Genie</em>
    </div>
  );
}
function Report() {
  const [result, set] = useState<any>();
  useEffect(() => {
    json("/api/report").then(set);
  }, []);
  if (!result?.summary) return <p>No report loaded.</p>;
  const s = result.summary;
  return (
    <>
      <small>Recorded evaluation · {result.source}</small>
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
      <Reliability data={result.repeated} extended={result.extended} />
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
  );
}
function Planner() {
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
      {friends.map((f, i) => (
        <div key={i} className="line">
          Guest {i + 1}
          <div className="pair">
            <select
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
              value={f.budget}
              onChange={(e) => update(i, { budget: +e.target.value })}
            />
          </div>
          <div className="chips">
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
        disabled={friends.some((f) => f.budget < 1)}
        onClick={() =>
          json("/api/group-plan", { friends })
            .then(show)
            .catch(() => show([]))
        }
      >
        Compare
      </button>
      {plans?.length === 0 && <p>No eligible shared menu found.</p>}
      {plans?.map((x: any) => (
        <div key={x.restaurant} className="order">
          <b>
            {x.restaurant} · ₹{x.total}
          </b>
          {!x.withinHostBudget && <p>Above your checkout budget</p>}
          {x.lines.map((l: any, i: number) => (
            <p key={i}>
              {i ? "Guest " + i : "You"} · {l.name} ₹{l.price}
            </p>
          ))}
        </div>
      ))}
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
    [link, setLink] = useState(""),
    [mobile, setMobile] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const refresh = async () => setMe(await json("/api/me"));
  const act = async (fn: () => Promise<any>) => {
    try {
      setNotice("");
      await fn();
    } catch (e: any) {
      setNotice(e.message);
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
        const snapshot = await api("/api/me", undefined, undefined, signal);
        merge(await snapshot.json());
        if (!poll)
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
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);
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
  const send = (text: string) =>
    act(async () => {
      if (!text.trim() || busy) return;
      setInput("");
      setBusy(true);
      setMobile(false);
      const msg: any = { user: text, tools: [], answer: "" };
      const update = () =>
        setMessages((old) => [...old.slice(0, -1), { ...msg }]);
      setMessages((old) => [...old, msg]);
      let complete = false;
      try {
        await lines(await api("/api/chat", { message: text }), (x) => {
          if (x.done) complete = true;
          if (x.tool) msg.tools.push(x);
          if (x.inference) (msg.models ??= []).push(x);
          if (x.text) msg.answer += x.text;
          if (x.actions) msg.actions = x.actions;
          if (x.breakdown) msg.breakdown = x.breakdown;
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
        });
        if (!complete || !msg.answer) throw Error("Reply interrupted.");
        if (voice && window.speechSynthesis)
          speechSynthesis.speak(new SpeechSynthesisUtterance(msg.answer));
        await refresh();
      } catch (e) {
        msg.preview = false;
        msg.dishes = msg.actions = msg.meals = undefined;
        msg.answer =
          "I couldn’t verify the result. Check your cart and Orders before retrying.";
        update();
        await refresh().catch(() => {});
        throw e;
      } finally {
        setBusy(false);
      }
    });
  function listen() {
    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SR) return setNotice("Speech input unavailable in this browser.");
    const rec = new SR();
    rec.lang = "en-IN";
    rec.onresult = (e: any) => setInput(e.results[0][0].transcript);
    rec.onerror = () =>
      setNotice("Microphone unavailable. Type your request instead.");
    rec.start();
  }
  const p = me?.profile || initial,
    c = me?.cart,
    o = me?.orders[0],
    usual = me?.orders.find((x: any) => x.status === "DELIVERED");
  const prompts = [
    [
      "Spicy under ₹300",
      "Something spicy under ₹300 in 30 minutes, no peanuts",
      Flame,
    ],
    ["Jain lunch", "Get me a light Jain lunch", Leaf],
    [
      "Budget dinner",
      "Vegetarian dinner without dairy under ₹350",
      IndianRupee,
    ],
    [
      "Meal for two",
      "Find dinner for two with a main course and dessert within ₹500",
      Utensils,
    ],
  ] as const;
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
      <header>
        <Logo />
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
              <button className="mobile" onClick={() => setMobile(!mobile)}>
                <ShoppingBag />
                {c.lines.length}
              </button>
            </nav>
          </>
        ) : (
          <button onClick={() => open("login")}>Sign in</button>
        )}
      </header>
      {!me ? (
        <section className="welcome">
          <div className="art">
            <Utensils />
            <Sparkles />
          </div>
          <small>FOOD ASSISTANT / SIX CITIES</small>
          <h1>
            What are you
            <br />
            <em>craving?</em>
          </h1>
          <p>Find a meal that fits your taste, your diet and your budget.</p>
          <div className="actions">
            <button
              className="primary"
              onClick={() => act(() => auth("eval/token", initial))}
            >
              Try the demo
            </button>
            <button onClick={() => open("signup")}>Create account</button>
          </div>
          <small>Simulated ordering · No payments</small>
        </section>
      ) : (
        <main>
          <section className="chat">
            <div className="scroll">
              {!messages.length ? (
                <div className="intro">
                  <div className="mark">
                    <Sparkles />
                  </div>
                  <h1>
                    What sounds <em>good?</em>
                  </h1>
                  <p>Tell me a dish, a budget, or both.</p>
                  <div className="actions">
                    {prompts.map(([label, text, Icon]) => (
                      <button key={label} onClick={() => send(text)}>
                        <Icon />
                        {label}
                      </button>
                    ))}
                  </div>
                  <WeatherChoice key={p.city} city={p.city} send={send} />
                  {usual && (
                    <button
                      onClick={() =>
                        send("find " + usual.lines[0].name.split(" (")[0])
                      }
                    >
                      Find my usual · {usual.lines[0].name}
                    </button>
                  )}
                </div>
              ) : (
                messages.map((m, i) => (
                  <article key={i}>
                    <div className="user">{m.user}</div>
                    <details>
                      <summary>
                        {m.tools.length}{" "}
                        {m.tools.length === 1 ? "tool call" : "tool calls"}
                        {m.models?.length ? " · AI details" : ""}
                      </summary>
                      {m.models?.map((x: any, j: number) => (
                        <small key={j}>
                          {x.inference} · {x.ms} ms{" "}
                          {x.ok
                            ? x.focus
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
                    <p>{m.answer || "Checking…"}</p>
                    {m.breakdown && <Breakdown data={m.breakdown} />}
                    {m.meals && (
                      <MealCards
                        meals={m.meals}
                        disabled={busy || i !== messages.length - 1}
                        send={send}
                      />
                    )}
                    {m.alternatives && <b>Alternatives · different dishes</b>}
                    {m.dishes?.map((d: any) => (
                      <div className="dish" key={d.id}>
                        <div>
                          <b>
                            {d.quantity > 1 ? d.quantity + " × " : ""}
                            {d.name}
                          </b>
                          <small>
                            {d.restaurant} · {d.veg_type} · spice{" "}
                            {d.spice_level}/5
                          </small>
                          <small>
                            <Star />
                            {d.rating} · {d.prep_minutes} + {d.travel} min ·{" "}
                            {d.allergens.join(", ") || "No listed allergens"}
                          </small>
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
                            busy || i !== messages.length - 1 || m.preview
                          }
                          onClick={() =>
                            m.swap
                              ? send("swap " + d.id)
                              : invite
                                ? act(async () => {
                                    await json("/api/join", {
                                      code: invite,
                                      dish_id: d.id,
                                    });
                                    setNotice("Added to shared cart");
                                  })
                                : send("add " + d.id)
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
                      (m.freshness && m.freshness === me.freshness ? (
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
              <input
                aria-label="Message Genie"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Genie in English or Hinglish…"
                maxLength={600}
              />
              <button
                type="button"
                title="Read replies"
                onClick={() => setVoice(!voice)}
              >
                {voice ? <Volume2 /> : <VolumeX />}
              </button>
              <button type="button" title="Voice input" onClick={listen}>
                <Mic />
              </button>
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
              <h2>Your cart</h2>
              <button title="Group order" onClick={() => open("share")}>
                <Users />
              </button>
            </div>
            <button onClick={() => open("profile")}>
              {p.diet} · ₹{p.budget} limit{" "}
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
            {!c.lines.length ? (
              <div className="empty">
                <ShoppingBag />
                <p>Your cart is empty</p>
                <small>Choose a dish to get started.</small>
              </div>
            ) : (
              <>
                {c.lines.map((d: any) => (
                  <div className="line" key={d.id}>
                    <b>{d.name}</b>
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
                        disabled={busy}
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
                <p>
                  <Clock /> {c.eta} min estimated · ₹{p.budget - c.total} left
                </p>
                <button
                  className="primary wide"
                  disabled={busy}
                  onClick={() => send("review")}
                >
                  Review order · ₹{c.total}
                </button>
                <button onClick={() => send("clear cart")}>Clear cart</button>
              </>
            )}
            {o && orderCard(o)}
          </aside>
        </main>
      )}
      {modal && (
        <div className="overlay">
          <section
            className={modal === "evaluations" ? "panel report-panel" : "panel"}
          >
            <div className="row">
              <h2>{modal}</h2>
              <button onClick={() => open("")}>
                <X />
              </button>
            </div>
            {["login", "profile", "signup"].includes(modal) ? (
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
                <Planner />
                <p>
                  Friends can add a single portion per click from a matching
                  restaurant. Only you can check out. Links expire in one hour.
                </p>
                <button
                  onClick={() =>
                    act(async () =>
                      setLink(
                        location.origin +
                          "/#" +
                          (await json("/api/invite", {})).code,
                      ),
                    )
                  }
                >
                  Create invite
                </button>
                <button
                  onClick={() =>
                    act(async () => {
                      await json("/api/invite", undefined, "DELETE");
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
                readOnly
                value={link}
                onClick={(e) => e.currentTarget.select()}
              />
            )}
          </section>
        </div>
      )}
      {notice && (
        <button className="notice" onClick={() => setNotice("")}>
          {notice} <X />
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
