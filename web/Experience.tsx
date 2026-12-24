import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  Mic,
  Square,
  MapPin,
  Check,
  ShoppingBag,
  ShieldCheck,
  Users,
  Bike,
  ChefHat,
  LockKeyhole,
  WandSparkles,
  Flame,
  Leaf,
  CircleDollarSign,
  MessageCircle,
} from "lucide-react";

export function Brand() {
  return (
    <div className="brand">
      <svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
        <rect width="44" height="44" rx="15" fill="currentColor" />
        <path
          d="M8 29h28M10 25a12 12 0 0 1 24 0M18 33h8M22 13V9"
          stroke="white"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="m33 4 1.5 4.5L39 10l-4.5 1.5L33 16l-1.5-4.5L27 10l4.5-1.5Z"
          fill="#ffed96"
        />
      </svg>
      <strong>
        Twiggy <i>Genie</i>
      </strong>
    </div>
  );
}

const prompts = [
  [
    "Spicy under ₹300",
    "Something spicy under ₹300 in 30 minutes, no peanuts",
    "30 min · No peanuts",
    Flame,
    "dosa",
  ],
  [
    "Jain lunch",
    "Get me a light Jain lunch",
    "Light & vegetarian",
    Leaf,
    "dal",
  ],
  [
    "Budget dinner",
    "Vegetarian dinner without dairy under ₹350",
    "Under ₹350 · No dairy",
    CircleDollarSign,
    "chole",
  ],
  [
    "Meal for two",
    "Find dinner for two with a main course and dessert within ₹500",
    "Main + dessert",
    Users,
    "thali",
  ],
] as const;

export function Ideas({
  pick,
  disabled = false,
}: {
  pick: (s: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="ideas">
      {prompts.map(([label, text, detail, Icon, img]) => (
        <button
          aria-label={label}
          key={label}
          onClick={() => pick(text)}
          disabled={disabled}
        >
          <span className={"photo " + img} aria-hidden="true">
            <Icon />
          </span>
          <span className="caption">
            <b>{label}</b>
            <small>{detail}</small>
          </span>
          <ArrowUpRight />
        </button>
      ))}
    </div>
  );
}

export function Landing({ demo, create, busy, invited }) {
  return (
    <section className="landing">
      <div className="hero">
        <div className="copy">
          <div className="eyebrow">
            <Sparkles />{" "}
            {invited
              ? "You're invited to a group order"
              : "Your AI food assistant"}
          </div>
          <h1>
            {invited ? "Dinner is" : "Good food,"}
            <br />
            <i>{invited ? "better together." : "just ask."}</i>
          </h1>
          <p>
            {invited
              ? "Sign in or use a demo profile to pick a dish for the shared cart. Only the host can place the group order."
              : "Tell Genie what you’re craving, your budget and what to leave out. Pick a dish, review your cart and follow it to your door."}
          </p>
          <div className="cta">
            <button className="sun" disabled={busy} onClick={() => demo()}>
              {busy ? "Opening…" : "Try the demo"}
              <ArrowRight />
            </button>
            <button className="outline" onClick={create}>
              Create account
            </button>
          </div>
          <small className="fine">
            <ShieldCheck />
            Simulated orders · No payment required
          </small>
        </div>
        <div className="hero-photo">
          <img
            src="/feast.webp"
            alt="Paneer tikka masala with naan, rice and lime"
            fetchPriority="high"
          />
          <button
            className="sample"
            disabled={busy}
            onClick={() => demo("Find paneer under ₹350, no peanuts")}
            aria-label="Try a paneer search"
          >
            <span>
              <Sparkles />
            </span>
            <span>
              <small>Try asking Genie</small>“Paneer under ₹350, no peanuts”
            </span>
            <ArrowUpRight />
          </button>
        </div>
      </div>
      <div className="inspire">
        <div>
          <h2>Start with a craving</h2>
          <small>Choose a prompt to explore the menu</small>
        </div>
        <div className="facts">
          <MapPin />6 cities <span />
          120 restaurants <span />
          3,000 dishes
        </div>
      </div>
      <Ideas pick={demo} disabled={busy} />
      <footer>
        Twiggy Genie{" "}
        <span>
          Illustrative food photography · Check the menu for ingredients
        </span>
      </footer>
    </section>
  );
}

export function How() {
  return (
    <div className="how">
      {[
        [
          MessageCircle,
          "Say what you want",
          "Type or dictate a request in English, Hindi or Hinglish. Edit the transcript before sending.",
        ],
        [
          WandSparkles,
          "Refine the shortlist",
          "Compare prices and delivery times. Try “fastest”, “more options” or “under ₹300”. The menu and your saved restrictions set the limits.",
        ],
        [
          ShoppingBag,
          "Review before ordering",
          "See the full cost and estimated time. Only a fresh confirmation places the simulated order. Group guests cannot check out for you.",
        ],
        [
          ShieldCheck,
          "Stay in control",
          "Use sample details. Allergen tags come from the catalogue and cannot verify cross-contact. No money changes hands.",
        ],
      ].map(([Icon, title, body]: any) => (
        <section key={title}>
          <Icon />
          <div>
            <b>{title}</b>
            <p>{body}</p>
          </div>
        </section>
      ))}
    </div>
  );
}

export function VoiceInput({ language, busy, transcribe, notice }) {
  const ref = useRef<any>(null);
  const [listening, setListening] = useState(false);
  const cancel = () => {
    const r = ref.current;
    ref.current = null;
    r?.abort();
    setListening(false);
  };
  useEffect(
    () => () => {
      const r = ref.current;
      ref.current = null;
      r?.abort();
    },
    [],
  );
  useEffect(() => {
    if (busy) cancel();
  }, [busy]);
  function listen() {
    if (listening) {
      cancel();
      return;
    }
    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SR) {
      notice("Speech input is unavailable here. Type your request instead.");
      return;
    }
    try {
      const r = (ref.current = new SR());
      r.lang = language;
      r.interimResults = false;
      r.continuous = false;
      r.onresult = (e) => {
        if (ref.current !== r) return;
        const words = e.results[0][0].transcript;
        if (words.length > 600)
          notice("That recording was too long. Please try a shorter request.");
        else transcribe(words);
        ref.current = null;
        setListening(false);
      };
      r.onerror = (e) => {
        if (ref.current !== r) return;
        ref.current = null;
        setListening(false);
        notice(
          e.error === "no-speech"
            ? "No speech detected. Try again."
            : "Microphone unavailable. Check permission or type instead.",
        );
      };
      r.onend = () => {
        if (ref.current === r) {
          ref.current = null;
          setListening(false);
        }
      };
      window.speechSynthesis?.cancel();
      notice("");
      setListening(true);
      r.start();
    } catch {
      ref.current = null;
      setListening(false);
      notice("Speech input could not start. Please type instead.");
    }
  }
  return (
    <button
      type="button"
      title="Voice input"
      aria-label={listening ? "Stop listening" : "Voice input"}
      aria-pressed={listening}
      disabled={busy}
      onClick={listen}
    >
      {listening ? (
        <>
          <Square />
          <span className="listening" role="status">
            Listening
          </span>
        </>
      ) : (
        <Mic />
      )}
    </button>
  );
}

export function Shares({ cart }) {
  if (!cart?.shares) return null;
  return (
    <div className="shares">
      <strong>
        {cart.groupLocked ? (
          <>
            <LockKeyhole /> Review locked
          </>
        ) : (
          <>
            <Users /> Group breakdown
          </>
        )}
      </strong>
      {cart.shares.map((x) => (
        <div className="row" key={x.label}>
          <span>{x.label}</span>
          <b>₹{x.total}</b>
        </div>
      ))}
    </div>
  );
}
export function Journey({ order }) {
  if (order.status === "CANCELLED") return null;
  const current = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ].indexOf(order.status);
  return (
    <ol className="journey" aria-label="Delivery progress">
      {[
        ["Placed", ShoppingBag],
        ["Accepted", Check],
        ["Cooking", ChefHat],
        ["On the way", Bike],
        ["Delivered", MapPin],
      ].map(([title, Icon]: any, i) => (
        <li
          key={title}
          aria-current={i === current ? "step" : undefined}
          className={i <= current ? "reached" : ""}
        >
          <Icon />
          <span>{title}</span>
        </li>
      ))}
    </ol>
  );
}
