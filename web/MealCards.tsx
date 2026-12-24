import React from "react";
import { Clock, Star } from "lucide-react";

export function Breakdown({ data: b }: { data: any }) {
  const stages = [
    ["Listed in " + b.city, b.matched],
    ["Open", b.open],
    ["Diet", b.diet],
    ["Allergens", b.allergens],
    ["Spice and rating", b.preferences],
    ["Within ₹" + b.cap, b.budget],
    ["Delivery time", b.eta],
  ] as const;
  return (
    <details className="breakdown">
      <summary>Why no match? · {b.matched} local listings</summary>
      <small>Number of dishes left after each check</small>
      {stages.map(([name, value], i) => (
        <div className="stage" key={name}>
          <span>{name}</span>
          <meter aria-label={name} min={0} max={b.matched || 1} value={value} />
          <b>{value}</b>
        </div>
      ))}
    </details>
  );
}
export function MealCards({
  meals,
  disabled,
  send,
}: {
  meals: any[];
  disabled: boolean;
  send: (s: string) => void;
}) {
  if (!meals.length) return null;
  return (
    <div className="meal-list">
      {meals.map((meal, i) => (
        <section className="meal-plan" key={i}>
          <div className="row">
            <b>{meal.labels.join(" · ")}</b>
            <span>
              <Star /> {meal.rating.toFixed(1)}
            </span>
          </div>
          {meal.lines.map((d) => (
            <div className="course" key={d.id}>
              <div>
                <b>
                  {d.quantity ?? meal.quantity} × {d.name}
                </b>
                <small>
                  {d.restaurant} · <Clock /> {d.eta} min
                </small>
                <small>
                  {d.veg_type} · spice {d.spice_level}/5 ·{" "}
                  {d.allergens.join(", ") || "No listed allergens"}
                </small>
              </div>
              <strong>₹{d.price * (d.quantity ?? meal.quantity)}</strong>
            </div>
          ))}
          <div className="row">
            <strong>₹{meal.total} total</strong>
            <small>₹{meal.remaining} left</small>
          </div>
          <small>
            {meal.split
              ? "Two separate orders"
              : "One restaurant · " + meal.eta + " min"}
          </small>
          <button disabled={disabled} onClick={() => send("meal " + (i + 1))}>
            Review plan {i + 1}
          </button>
        </section>
      ))}
    </div>
  );
}

export function Reliability({
  data: r,
  extended,
}: {
  data: any;
  extended: any;
}) {
  if (!r) return null;
  return (
    <section className="reliability">
      <b>Three fresh sessions per case</b>
      <div className="metrics">
        <div>
          <strong>
            {r.allPass}/{r.caseCount}
          </strong>
          <small>All three passed</small>
        </div>
        <div>
          <strong>
            {r.passed}/{r.attempted}
          </strong>
          <small>Individual passes</small>
        </div>
      </div>
      <p>
        {r.violations} violations detected · {r.errors} errors · {r.p95Ms} ms
        p95
      </p>
      <small>Incomplete cases · {r.incomplete.join(", ") || "None"}</small>
      <p>
        <b>
          {r.recovery.passed}/{r.recovery.offered}
        </b>{" "}
        scripted alternative selections completed checkout in{" "}
        {r.recovery.extraCalls} extra tool calls. These are counted separately.
      </p>
      {extended && (
        <>
          <b>Additional checks</b>
          {Object.entries(extended).map(([name, c]: [string, any]) => (
            <div className="row" key={name}>
              <span>{name}</span>
              <b>
                {c.passed}/{c.attempted}
              </b>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
