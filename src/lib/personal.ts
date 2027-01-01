import { z } from "zod";
import * as chrono from "chrono-node";
import { findAmount, toISODate } from "./parser";
import { fromISODate } from "./dates";

export const snapshot = z.array(
  z.object({
    id: z.uuid(),
    person: z.string(),
    borrowed: z.boolean(),
    principal: z.int(),
    opened: z.iso.date(),
    due: z.iso.date().nullable(),
    payments: z.array(
      // `id` is missing in snapshots saved before 1.4.0.
      z.object({ id: z.uuid().optional(), paid: z.iso.date(), cents: z.int() }),
    ),
  }),
);
export type PersonalLoan = z.infer<typeof snapshot>[number];
export const outstanding = (l: PersonalLoan) =>
  l.principal - l.payments.reduce((n, p) => n + p.cents, 0);
export function cashFlow(loans: PersonalLoan[], today: string, from = "") {
  return loans.reduce(
    (sum, l) =>
      sum +
      (l.borrowed ? 1 : -1) *
        ((l.opened >= from && l.opened <= today ? l.principal : 0) -
          l.payments.reduce(
            (n, p) => n + (p.paid >= from && p.paid <= today ? p.cents : 0),
            0,
          )),
    0,
  );
}
export function commitments(
  loans: PersonalLoan[],
  period: { from: string; to: string },
) {
  let paid = 0,
    due = 0;
  for (const l of loans.filter((l) => l.borrowed)) {
    if (l.due && l.due < period.to) due += outstanding(l);
    for (const p of l.payments)
      if (p.paid >= period.from && p.paid < period.to) paid += p.cents;
  }
  return { paid, due, total: paid + due };
}
export type Entry = {
  person: string;
  borrowed: boolean;
  cents: number;
  due?: string;
  loan?: string;
};
function deadline(raw: string, today: string, payday?: string) {
  const now = fromISODate(today);
  const s = raw.trim().replace(/^(?:el|la)\s+/i, "");
  if (/^(?:pr[oó]xima )?quincena$/i.test(s)) return payday;
  if (/^\d{1,2}$/.test(s)) {
    const d = Number(s);
    for (let i = 0; i < 3; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() + i, d);
      if (date.getDate() === d && date >= now) return toISODate(date);
    }
    return;
  }
  const date =
    chrono.es.parseDate(s, now, { forwardDate: true }) ??
    chrono.en.parseDate(s, now, { forwardDate: true });
  return date ? toISODate(date) : undefined;
}
const key = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function parsePersonal(
  text: string,
  today: string,
  loans: PersonalLoan[],
  payday?: string,
) {
  const parts = text
    .trim()
    .replace(/[.!?]+$/, "")
    .split(/\s+(?:hasta|para|due)\s+/i);
  const body = parts[0];
  const match = body.match(
    /^(.*?)\b(me prestaron|me prest[oó]|pr[eé]stamo|le prest[eé]|le devolv[ií]|le abon[eé]|le pagu[eé]|me pag[oó]|me devolvi[oó]|me abon[oó]|sald[eé] lo de|borrowed|lent|repaid|paid me back)(?=\s|$)(.*)$/iu,
  );
  if (!match) return null;
  const verb = key(match[2]);
  if (verb === "prestamo" && match[1].trim()) return null;
  const borrowed = ![
    "le preste",
    "me devolvio",
    "me abono",
    "me pago",
    "lent",
    "paid me back",
  ].includes(verb);
  const payment = /devol|abon|salde|pag|repaid|paid me/.test(verb);
  const rest = match[1] + " " + match[3];
  const amount = findAmount(rest);
  const name = (
    amount
      ? rest.slice(0, amount.span.start) + " " + rest.slice(amount.span.end)
      : rest
  )
    .trim()
    .replace(/^,|,$/g, "")
    .trim()
    .replace(/^(a|de|from|to)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const person = name || "—";
  const matches = loans.filter(
    (l) =>
      l.borrowed === borrowed &&
      key(l.person) === key(person) &&
      outstanding(l) > 0,
  );
  // "Me pagó" also means salary or a sale: only an open loan settles it.
  if (/pag/.test(verb) && !matches.length) return null;
  const loan = payment && matches.length === 1 ? matches[0] : undefined;
  const due = parts[1] ? deadline(parts[1], today, payday) : undefined;
  const cents =
    loan && verb === "salde lo de" && !amount
      ? outstanding(loan)
      : (amount?.cents ?? 0);
  return {
    entry: {
      person: loan?.person ?? person,
      borrowed,
      cents,
      due,
      loan: loan?.id,
    },
    payment,
    currency: amount?.currency,
    invalidDate:
      parts.length > 1 && (!due || due < today || payment || parts.length > 2),
    invalidPayment: payment && (!loan || cents > outstanding(loan)),
    invalidName: /\d/.test(person) || person.length > 80,
  };
}
