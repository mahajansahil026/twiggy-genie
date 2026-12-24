// Feature hashing for short Hindi utterances. The vector retains no vocabulary.
export function features(text: string) {
  const f = new Map<number, number>();
  const add = (s: string, weight: number) => {
    let h = 2166136261;
    for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
    const id = h & 4095;
    f.set(id, (f.get(id) ?? 0) + (h < 0 ? -weight : weight));
  };
  let prev = "^";
  for (const token of text
    .normalize("NFC")
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
    add(token, 2);
    add(prev + " " + token, 1);
    prev = token;
    const word = "^" + token + "$";
    for (let i = 0; i < word.length - 1; i++)
      for (let k = 2; k <= 4 && i + k <= word.length; k++)
        add(word.slice(i, i + k), 0.36);
  }
  const norm = Math.hypot(...f.values()) || 1;
  return Array.from(f, ([index, val]) => [index, val / norm] as const);
}
export function scoreHindi(
  model: { bias: number; weights: number[] },
  xs: ReturnType<typeof features>,
) {
  return xs.reduce((a, [k, v]) => a + model.weights[k] * v, model.bias);
}
