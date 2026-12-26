import { expect, it } from "vitest";
import { amortize, type Payment } from "./credits";
const payment: Payment = {
  paid: 280000,
  capital: null,
  credit: "A",
  automatic: true,
  tx: "1",
  day: "2026-12-31",
  note: "",
};
it("keeps undisclosed costs pending", () => {
  const result = amortize(3900000, [payment, { ...payment, capital: 210000 }]);
  expect(result.remaining).toBe(369000000);
  expect(result.pending).toBe(1);
  expect(result.charges).toBe(7000000);
  expect(result.rows[1].canReconcile).toBe(false);
});
it("applies principal and manual payments in cents", () => {
  const result = amortize(500, [
    { ...payment, paid: 400, capital: 350.75 },
    { ...payment, automatic: false, paid: 149.25, capital: 149.25 },
  ]);
  expect(result.rows[1].before).toBe(14925);
  expect(result.remaining).toBe(0);
  expect(result.charges).toBe(4925);
});
