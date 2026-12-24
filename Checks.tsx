import "./checks.css";
export function Checks({
  snapshot: v,
  estimate: q,
}: {
  snapshot?: any;
  estimate?: any;
}) {
  if (q)
    return (
      <section className="genie-checks" aria-label="Price simulation">
        <header>
          What if? <span>Estimate only</span>
        </header>
        <div>
          <span>Current cart</span>
          <b>₹{q.current}</b>
        </div>
        <div>
          <span>
            With {q.quantity} × {q.name}
          </span>
          <b>₹{q.total}</b>
        </div>
        <div>
          <span>Compared with ₹{q.cap}</span>
          <b>
            {q.total > q.cap ? "Over by " : "Left "}₹{Math.abs(q.total - q.cap)}
          </b>
        </div>
      </section>
    );
  if (!v) return null;
  return (
    <details className="genie-checks">
      <summary>
        {v.blocked
          ? "Why checkout paused"
          : v.preview
            ? "How this order was checked"
            : "Updated cart limits"}
      </summary>
      <div>
        <span>Cart version {v.version}</span>
        <b>{v.preview ? "Preview" : "Limits updated"}</b>
      </div>
      {v.lines.map((x, i) => (
        <div key={i}>
          <span>{x.name}</span>
          <b>× {x.quantity}</b>
        </div>
      ))}
      <div>
        <span>{v.split ? "Combined price" : "Cart price"}</span>
        <b>
          ₹{v.total} / ₹{v.cap}
        </b>
      </div>
      <div>
        <span>Estimated time</span>
        <b>
          {v.eta} min{v.minutes ? " / " + v.minutes + " min" : ""}
        </b>
      </div>
      <div>
        <span>Diet</span>
        <b>{v.diet}</b>
      </div>
      <small>
        {v.blocked
          ? "A restriction needs attention. The previous preview is invalid."
          : v.preview
            ? "Open restaurant, diet and listed allergens checked at preview. Separate confirmation required."
            : "Previous approval cleared. Review before confirming."}
      </small>
    </details>
  );
}
