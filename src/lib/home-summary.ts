import type { SummaryRow } from "./data";
import { totalsByCurrency, type CurrencyCode } from "./money";

export function homeSummary(rows: SummaryRow[], currency: CurrencyCode) {
  const [{ spentCents, incomeCents }, ...others] = totalsByCurrency(
    rows,
    currency,
  );
  return {
    spentCents,
    incomeCents,
    balanceCents: incomeCents - spentCents,
    others,
  };
}
