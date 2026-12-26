import { expect, it } from "vitest";
import { savingsStatus } from "./pockets";

it("tracks opening balances separately from transfers and restores cash on withdrawal", () => {
  const initial = [{ balance: 450000, net: 0 }];
  const status = (amount: number) =>
    savingsStatus(
      [...initial, { balance: amount, net: amount }],
      200000,
      123500,
    );
  expect(status(0)).toEqual({
    balance: 450000,
    net: 0,
    pending: 200000,
    free: 323500,
  });
  expect(status(200000)).toEqual({
    balance: 650000,
    net: 200000,
    pending: 0,
    free: 123500,
  });
  expect(status(150000).free).toBe(173500);
  expect(status(350000).free).toBe(-26500);
  expect(status(350000).pending).toBe(0);
});
