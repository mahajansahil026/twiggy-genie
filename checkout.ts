// Consent is an exact command. Only this boundary can call place_order.
export function checkout(
  session: string,
  call: (name: string, input?: any) => Promise<any>,
  emit: (event: any) => void,
  hi: boolean,
  pending: Map<string, any>,
  lastOrder: Map<string, string>,
  candidates: Map<string, any>,
) {
  const review = async () => {
    const p = await call("preview_order");
    pending.set(session, {
      confirmation_id: p.confirmation_id,
      expires_at: p.expires_at,
    });
    emit({ preview: true, freshness: p.expires_at + "-first", split: p.split });
    if (hi)
      return (
        p.lines.map((x) => x.quantity + " × " + x.name).join(", ") +
        " • ₹" +
        p.total +
        " • " +
        p.eta +
        " मिनट। " +
        (p.split
          ? "मिठाई अलग है। कुल ₹" + p.split.combined + "। उसके लिए फिर अनुमति लूँगा। "
          : "") +
        (p.high_value ? "₹2,000 से ऊपर दो बार पुष्टि चाहिए। " : "") +
        "क्या यह सिम्युलेटेड ऑर्डर करूँ? पुष्टि के लिए हाँ कहें।"
      );
    const prompt = p.split
      ? "This approves only the first order. Dessert needs another ₹" +
        p.split.total +
        " and separate approval. Combined ₹" +
        p.split.combined +
        ". "
      : "";
    return (
      prompt +
      p.lines.map((x: any) => x.quantity + " × " + x.name).join(", ") +
      " • ₹" +
      p.total +
      " • " +
      p.eta +
      " min. " +
      (p.high_value ? "Above ₹2,000, two approvals required. " : "") +
      "Place this simulated order? Say yes to confirm."
    );
  };

  async function approve(previous: any, expectedPreview?: string | null) {
    const approval = pending.get(session);
    if (!approval && hi) return "पहले कार्ट की समीक्षा करें। अभी कोई ऑर्डर नहीं हुआ।";
    if (!approval)
      return previous
        ? "No order placed. Select a specific dish or meal, then review it first."
        : "Please review your cart first.";
    pending.delete(session);
    const marker =
      approval.expires_at +
      (approval.second_confirmation_id ? "-second" : "-first");
    if (expectedPreview !== undefined && expectedPreview !== marker) {
      return hi
        ? "कार्ट की फिर समीक्षा करें।"
        : "That preview changed in another tab. Please review your cart again.";
    }
    const { expires_at, ...ids } = approval;
    const o = await call("place_order", ids);
    if (o.second_confirmation_id) {
      pending.set(session, {
        ...approval,
        second_confirmation_id: o.second_confirmation_id,
      });
      emit({ preview: true, freshness: expires_at + "-second" });
      if (hi)
        return (
          "कुल खर्च ₹2,000 से ऊपर है। ₹" + o.total + " के ऑर्डर के लिए फिर हाँ कहें।"
        );
      return (
        "This plan exceeds ₹2,000. Please confirm again with yes for the current ₹" +
        o.total +
        " order."
      );
    }
    lastOrder.set(session, o.order_id);
    if (o.split) {
      candidates.set(session, { dessert: true });
      emit({ actions: ["Review dessert", "No"] });
      return (
        "First order " +
        o.order_id +
        " placed for ₹" +
        o.total +
        ". Dessert has not been ordered. Review " +
        o.split.name +
        " for ₹" +
        o.split.total +
        "?"
      );
    }
    if (hi)
      return (
        "सिम्युलेटेड ऑर्डर " + o.order_id + " हो गया। डिलीवरी की स्थिति कार्ट में देखें।"
      );
    return (
      "Order " +
      o.order_id +
      " placed. Watch the simulated delivery in your cart."
    );
  }
  return { review, approve };
}
