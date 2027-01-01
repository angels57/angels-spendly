// Must match translate() in transaction_summary, so list and totals agree.
const ACCENTS: Record<string, string> = {
  a: "aá",
  e: "eé",
  i: "ií",
  o: "oó",
  u: "uúü",
  n: "nñ",
};
const PLAIN = new Map(
  Object.entries(ACCENTS).flatMap(([base, set]) =>
    [...set].map((c) => [c, base] as const),
  ),
);

/** Literal, accent-insensitive pattern for a case-insensitive Postgres match. */
export function accentPattern(q: string) {
  return [...q.toLowerCase()]
    .map((c) => {
      const base = PLAIN.get(c);
      if (base) return `[${ACCENTS[base]}${ACCENTS[base].toUpperCase()}]`;
      return /[\\^$.*+?()[\]{}|]/.test(c) ? "\\" + c : c;
    })
    .join("");
}
