import type { Snapshot } from "./snapshot";
import type { Operation, Scope } from "./model";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const a: Scope = { userId: uuid(1), listId: uuid(2), currency: "COP" };
export const b: Scope = { userId: uuid(3), listId: uuid(4), currency: "COP" };
const day = "2027-01-01";
const createdAt = Date.parse(day + "T12:00:00Z");

export const op = {
  id: uuid(5),
  scope: a,
  day,
  createdAt,
  type: "tx",
  source: "manual",
  input: {
    amountCents: 10000,
    currency: "COP",
    date: day,
    kind: "expense",
    categoryId: null,
    note: "Mercado",
  },
} satisfies Operation;

export const friday = {
  id: uuid(6),
  scope: a,
  day,
  createdAt: createdAt + 1,
  type: "loan",
  input: { person: "Ana", borrowed: true, cents: 50000, due: "2027-01-08" },
} satisfies Operation;
export const loan = friday;
export const payment = {
  id: uuid(7),
  scope: a,
  day,
  createdAt: createdAt + 2,
  type: "loan",
  dependsOn: loan.id,
  input: { person: "Ana", borrowed: true, cents: 20000, loan: loan.id },
} satisfies Operation;

export const expense100 = op,
  borrow500 = friday,
  pay200 = payment;
export const base1000: Snapshot = {
  scope: a,
  asOf: day,
  fetchedAt: createdAt,
  revision: createdAt * 1000,
  period: { from: day, to: "2027-01-16", end: "2027-01-15" },
  balanceCents: 100000,
  anchor: null,
  opening: 0,
  incomeCents: 100000,
  spentCents: 0,
  others: [],
  categories: [],
  recent: [],
  loans: [],
  pockets: [],
  dues: [],
  receipts: [],
  acknowledgedIds: [],
};
export const confirmed: Snapshot = {
  ...base1000,
  revision: base1000.revision + 1,
  balanceCents: 120000,
  spentCents: 10000,
  loans: [
    {
      id: loan.id,
      person: "Ana",
      opened: day,
      borrowed: true,
      principal: 50000,
      due: friday.input.due,
      payments: [{ paid: day, cents: 20000 }],
    },
  ],
  receipts: [op, loan, payment],
  acknowledgedIds: [op.id, loan.id, payment.id],
};
