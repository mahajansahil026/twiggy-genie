import { App } from "@modelcontextprotocol/ext-apps";
const app = new App({ name: "Twiggy cart", version: "1.0.0" });
const panel = document.querySelector("section");
const refresh = document.querySelector("button");
refresh.disabled = true;
panel.setAttribute("aria-live", "polite");
let latest = -1;
function show(result) {
  const cart = result?.structuredContent;
  if (!cart?.lines || result.isError) {
    panel.textContent = "Cart unavailable. Refresh to try again.";
    return;
  }
  // A delayed host event must not replace a newer response.
  if (cart.version < latest) return;
  latest = cart.version ?? latest;
  panel.replaceChildren();
  for (const item of cart.lines) {
    const p = document.createElement("p");
    p.textContent =
      item.quantity + " × " + item.name + " · ₹" + item.price * item.quantity;
    panel.append(p);
  }
  const total = document.createElement("strong");
  total.textContent = cart.lines.length
    ? "₹" + cart.total + " · " + cart.eta + " min"
    : "Your cart is empty";
  panel.append(total);
  if (cart.hold) {
    const warning = document.createElement("p");
    warning.setAttribute("role", "alert");
    warning.textContent = "Checkout paused. " + cart.hold.message;
    panel.append(warning);
  }
  if (cart.lines.length && cart.limits) {
    const info = document.createElement("p");
    const { cap, remaining, diet, excludes, minutes } = cart.limits;
    info.textContent = [
      "₹" +
        remaining +
        " left of ₹" +
        cap +
        (cart.split ? " after dessert" : ""),
      diet,
      ...(minutes ? ["within " + minutes + " min"] : []),
      ...excludes.map((x) => "no " + x.replaceAll("_", " ")),
    ].join(" · ");
    panel.append(info);
  }
}
app.ontoolresult = show;
refresh.onclick = async () => {
  refresh.disabled = true;
  panel.setAttribute("aria-busy", "true");
  try {
    show(await app.callServerTool({ name: "view_cart", arguments: {} }));
  } catch {
    show(null);
  } finally {
    refresh.disabled = false;
    panel.removeAttribute("aria-busy");
  }
};
app
  .connect()
  .then(() => {
    refresh.disabled = false;
  })
  .catch(
    () => (panel.textContent = "Open this card in a compatible MCP host."),
  );
