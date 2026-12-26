import { expect, it } from "vitest";
import { sameTransaction } from "./transaction-retry";

const entry = {
  id: "attempt",
  list_id: "personal",
  created_by: "owner",
  kind: "expense",
  amount: 15.25,
  currency: "USD",
  category_id: null,
  occurred_on: "2026-12-26",
  note: "Netflix",
  source: "text",
  recurring_id: null,
} as const;

it("accepts only a retry of the same user's exact transaction", () => {
  expect(sameTransaction(entry, { ...entry })).toBe(true);
  for (const key of Object.keys(entry)) {
    expect(
      sameTransaction(entry, {
        ...entry,
        [key]: key === "amount" ? 15.26 : "different",
      }),
      key,
    ).toBe(false);
  }
});
