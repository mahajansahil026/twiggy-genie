// Opt-in only. Count a preference once per completed personal order,
// regardless of the quantity. No text, payment or address information.
export type Rating = { name: string; vote: "like" | "less" };
export function remember(
  old: Rating[] = [],
  name: string,
  vote: Rating["vote"] | "remove",
) {
  const next = old.filter((x) => x.name !== name);
  if (vote !== "remove") next.unshift({ name, vote });
  return next.slice(0, 40);
}
export function personalize(
  choices: any[],
  history: any[][],
  ratings: Rating[] = [],
) {
  const orderCount = (count: number) =>
    history.length === 1
      ? "your last personal order"
      : count + " of your last " + history.length + " personal orders";
  const canonical = (name: string) => name.split(" (")[0];
  const scored = choices.map((d, index) => {
    let affinity = 0;
    let same = 0,
      cuisine = 0,
      heat = 0;
    for (const [i, lines] of history.entries()) {
      const exact = lines.some((x) => canonical(x.name) === canonical(d.name));
      const kind = lines.some((x) => x.cuisine === d.cuisine);
      const spice = lines.some((x) => x.spice_level === d.spice_level);
      same += Number(exact);
      cuisine += Number(kind);
      heat += Number(spice);
      // Give recent orders more weight. Exact repeats dominate broad preferences.
      affinity +=
        (exact ? 5 : kind ? 2 : 0) / (1 + i / 4) +
        (spice ? 0.5 : 0) / (1 + i / 4);
    }
    const vote = ratings.find((x) => x.name === canonical(d.name))?.vote;
    // Explicit votes take precedence over inferred history, within the eligible set.
    const preference = vote === "like" ? 1 : vote === "less" ? -1 : 0;
    const reason =
      vote === "like"
        ? "You marked this dish as a favourite."
        : vote === "less"
          ? "You asked to see this dish less often."
          : same
            ? "You picked " +
              canonical(d.name) +
              " in " +
              orderCount(same) +
              "."
            : cuisine
              ? d.cuisine + " appeared in " + orderCount(cuisine) + "."
              : heat
                ? "Spice " +
                  d.spice_level +
                  "/5 matches " +
                  heat +
                  " past " +
                  (heat === 1 ? "order." : "orders.")
                : "A new option within your current limits.";
    return { d, index, affinity, reason, preference };
  });
  scored.sort(
    (a, b) =>
      b.preference - a.preference ||
      b.affinity - a.affinity ||
      a.index - b.index,
  );
  // Show the best eligible variant of each dish first. Keep all remaining
  // sizes and restaurants available on subsequent pages, in ranked order.
  const seen = new Set<string>();
  const first: typeof scored = [],
    more: typeof scored = [];
  for (const entry of scored) {
    const key = canonical(entry.d.name);
    (seen.has(key) ? more : first).push(entry);
    seen.add(key);
  }
  choices.splice(
    0,
    choices.length,
    ...[...first, ...more]
      .sort((a, b) => Number(a.preference < 0) - Number(b.preference < 0))
      .map(({ d, reason }) =>
        history.length || ratings.length ? { ...d, reason } : d,
      ),
  );
}
