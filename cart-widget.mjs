import { App } from "@modelcontextprotocol/ext-apps";
const app = new App({ name: "Twiggy cart", version: "1.0.0" });
const panel = document.querySelector("section");
function show(result) {
  const cart = result.structuredContent;
  if (!cart?.lines) return;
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
}
app.ontoolresult = show;
document.querySelector("button").onclick = async () =>
  show(await app.callServerTool({ name: "view_cart", arguments: {} }));
app
  .connect()
  .catch(
    () => (panel.textContent = "Open this card in a compatible MCP host."),
  );
