import { it, expect } from "vitest";
import {
  isUrgent,
  nearLimit,
  savingsGap,
  recommend,
  type AdviceInput,
} from "./home-assistant";
const credit = {
  label: "Banco",
  day: "2026-01-14",
  cents: 28000000,
  linked: true,
};
function state(): AdviceInput {
  return {
    today: "2026-01-13",
    balance: 34947000,
    dues: [credit],
    credits: [credit],
    plan: {
      categories: ["fun"],
      wants: 10000,
      needs: 20000000,
      obligations: 30000000,
      extra: 0,
      savings: 5000000,
    },
    activity: {
      rows: [],
      reserve: 0,
      foreignCount: 0,
      earliest: null,
      savings: 0,
    },
  };
}
const expense = {
  kind: "expense" as const,
  bucket: null,
  category_id: "fun",
  name: "Cine",
  entries: 1,
  cents: 8500,
};
it("prioritizes all dues before a credit, then spending and saving", () => {
  const s = state();
  s.activity.rows = [expense];
  expect(
    recommend({ ...s, dues: [credit, { ...credit, cents: 7000000 }] }),
  ).toMatchObject({ kind: "shortfall", gap: 53000 });
  expect(recommend(s)).toMatchObject({ kind: "credit" });
  s.dues = [];
  expect(recommend(s).kind).toBe("limit");
  s.activity.rows = [{ ...expense, cents: 8499 }];
  expect(recommend(s).kind).toBe("save");
  s.activity.rows = [{ ...expense, cents: 60000000 }];
  expect(recommend(s).kind).toBe("over");
});
it("keeps the current balance intact and checks upcoming commitments before savings", () => {
  const s = state();
  s.credits = [];
  s.balance = credit.cents;
  expect(recommend(s)).toMatchObject({ kind: "save", covered: false });
  expect(s.balance).toBe(credit.cents);
  expect(recommend({ ...s, balance: -1, dues: [] }).kind).toBe("shortfall");
});
it("counts only salary categories, not bonuses, then unclassified entries and completed goals", () => {
  const s = state();
  s.dues = [];
  s.plan!.savings = 0;
  s.activity.rows = [{ ...expense, kind: "income", name: "Nómina" }];
  expect(recommend(s).kind).toBe("salary");
  s.activity.rows[0].name = "Prima";
  expect(recommend(s).kind).toBe("review");
  s.plan!.savings = 500;
  s.activity.savings = 500;
  s.activity.rows.push({ ...expense, category_id: null, entries: 2 });
  expect(recommend(s)).toMatchObject({ kind: "classify", count: 2 });
  s.activity.rows.pop();
  expect(recommend(s).kind).toBe("done");
  s.plan = null;
  expect(recommend(s).kind).toBe("setup");
});
it("ignores credits outside the upcoming week", () => {
  const s = state();
  s.today = "2026-01-05";
  expect(recommend(s).kind).toBe("save");
});
it("uses the same warning threshold in the assistant and category view", () => {
  expect(nearLimit(8499, 10000)).toBe(false);
  expect(nearLimit(8500, 10000)).toBe(true);
  expect(nearLimit(0, 0)).toBe(false);
  expect(nearLimit(1, 0)).toBe(true);
});
it("does not ask to save again what was withdrawn to spend", () => {
  expect(savingsGap(10000, -500)).toBe(10000);
  expect(savingsGap(0, -500)).toBe(0);
  expect(savingsGap(10000, 12000)).toBe(0);
});
it("puts overdue bills before a credit and subtracts all of them", () => {
  const s = state();
  s.dues = [
    { label: "Internet", day: "2026-01-10", cents: 100000 },
    { label: "Luz", day: "2026-01-12", cents: 200000 },
    credit,
  ];
  expect(recommend(s)).toEqual({
    kind: "overdue",
    count: 2,
    cents: 300000,
    first: s.dues[0],
  });
});
it("suggests the nearest bill, not a later credit", () => {
  const s = state();
  s.today = "2026-01-08";
  const bill = { label: "Banco", day: "2026-01-11", cents: 100000 };
  s.dues = [bill, credit];
  expect(recommend(s)).toMatchObject({
    kind: "batch",
    batch: { day: bill.day, cents: 100000 },
  });
});
it("interrupts Home only for what needs action", () => {
  const overdue = { ...credit, day: "2026-01-10" };
  expect(isUrgent(recommend({ ...state(), dues: [overdue] }))).toBe(true);
  expect(isUrgent(recommend({ ...state(), balance: 1 }))).toBe(true);
  const quiet = recommend({ ...state(), dues: [], credits: [] });
  expect(quiet.kind).toBe("save");
  expect(isUrgent(quiet)).toBe(false);
  // Without a plan there is no payday to answer with.
  expect(isUrgent({ kind: "setup" })).toBe(true);
});
