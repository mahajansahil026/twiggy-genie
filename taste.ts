// Opt-in only. Count a preference once per completed personal order,
// regardless of the quantity. No text, payment or address information.
export function personalize(choices: any[], history: any[][]) {
  if (!history.length) return;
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
    const reason = same
      ? "You picked " +
        canonical(d.name) +
        " in " +
        same +
        " of your last " +
        history.length +
        (history.length === 1 ? " eligible order." : " eligible orders.")
      : cuisine
        ? d.cuisine +
          " appeared in " +
          cuisine +
          " of your last " +
          history.length +
          (history.length === 1 ? " eligible order." : " eligible orders.")
        : heat
          ? "Spice " +
            d.spice_level +
            "/5 matches " +
            heat +
            " past " +
            (heat === 1 ? "order." : "orders.")
          : "A new option within your current limits.";
    return { d, index, affinity, reason };
  });
  scored.sort((a, b) => b.affinity - a.affinity || a.index - b.index);
  choices.splice(
    0,
    choices.length,
    ...scored.map(({ d, reason }) => ({ ...d, reason })),
  );
}
