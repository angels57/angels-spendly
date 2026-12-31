import { cashFlow, commitments, outstanding } from "../personal";
import { shift } from "../period-report";
import { transactionInputSchema } from "../schemas";
import type { Operation } from "./model";
import type { Snapshot } from "./snapshot";
import { sameScope } from "./store";

export type View = Snapshot & {
  pendingCount: number;
  staleMonth: boolean;
  stalePeriod: boolean;
  commitments: ReturnType<typeof commitments>;
};

export function project(
  base: Snapshot,
  ops: Operation[],
  today = base.asOf,
): View {
  const month = base.month && { ...base.month };
  const pay = base.pay && { ...base.pay };
  const savedMonth = (month?.from ?? base.asOf).slice(0, 7);
  const spentThisMonth = { ...base.spentThisMonth };
  const loans = structuredClone(base.loans);
  let { balanceCents, incomeCents, spentCents } = base;
  const anchor = base.anchor ?? "";
  const seen = new Set(base.acknowledgedIds);
  let pendingCount = 0;
  for (const op of [...ops].sort((a, b) => a.createdAt - b.createdAt)) {
    if (!sameScope(base.scope, op.scope) || seen.has(op.id)) continue;
    seen.add(op.id);
    if (op.type === "tx") {
      const input = transactionInputSchema.safeParse(op.input).data;
      if (!input || input.currency !== base.scope.currency) continue;
      if (
        input.categoryId !== null &&
        !base.categories.some(
          (c) => c.id === input.categoryId && c.kind === input.kind,
        )
      )
        continue;
      if (input.date <= today) {
        for (const totals of [month, pay]) {
          if (!totals || input.date < totals.from) continue;
          if (totals === month && !input.date.startsWith(savedMonth)) continue;
          if (totals === pay && base.period && input.date >= base.period.to)
            continue;
          if (input.kind === "income") totals.income += input.amountCents;
          else totals.expenses += input.amountCents;
        }
        if (
          input.kind === "expense" &&
          input.categoryId &&
          input.date.startsWith(savedMonth)
        ) {
          spentThisMonth[input.categoryId] =
            (spentThisMonth[input.categoryId] ?? 0) + input.amountCents;
        }
      }
      if (input.date >= anchor && input.date <= today) {
        if (input.kind === "income") {
          incomeCents += input.amountCents;
          balanceCents += input.amountCents;
        } else {
          spentCents += input.amountCents;
          balanceCents -= input.amountCents;
        }
      }
    } else {
      const { person, borrowed, cents, due, loan } = op.input;
      if (
        !Number.isSafeInteger(cents) ||
        cents <= 0 ||
        cents > 999999999999 ||
        !person.trim() ||
        person.trim().length > 80 ||
        (op.dependsOn && op.dependsOn !== loan) ||
        (due && (loan || due < op.day))
      )
        continue;
      if (loan) {
        const parent = loans.find((l) => l.id === loan);
        if (
          !parent ||
          parent.opened > op.day ||
          parent.person !== person.trim() ||
          parent.borrowed !== borrowed ||
          outstanding(parent) < cents
        )
          continue;
        parent.payments.push({ paid: op.day, cents });
      } else {
        if (loans.some((l) => l.id === op.id)) continue;
        loans.push({
          id: op.id,
          person: person.trim(),
          borrowed,
          principal: cents,
          due: due ?? null,
          opened: op.day,
          payments: [],
        });
      }
    }
    pendingCount++;
  }
  balanceCents +=
    cashFlow(loans, today, anchor) - cashFlow(base.loans, base.asOf, anchor);
  const period = base.period ?? { from: base.asOf, to: shift(base.asOf, 8) };
  const dues = [...base.dues];
  for (const loan of loans) {
    if (
      loan.borrowed &&
      loan.due &&
      loan.due < period.to &&
      outstanding(loan) > 0
    )
      dues.push({
        day: loan.due,
        label: loan.person,
        cents: outstanding(loan),
      });
  }
  dues.sort((a, b) => a.day.localeCompare(b.day));
  return {
    ...base,
    month,
    pay,
    spentThisMonth,
    loans,
    dues,
    balanceCents,
    incomeCents,
    spentCents,
    pendingCount,
    staleMonth: !today.startsWith(savedMonth),
    stalePeriod:
      !!base.period && (today < base.period.from || today >= base.period.to),
    commitments: commitments(loans, period),
  };
}
