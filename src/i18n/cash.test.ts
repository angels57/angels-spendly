import { expect, test } from "vitest";
import { spendingMessage } from "./cash";
test("compares period spending to recorded income without capping it", () => {
  expect(spendingMessage(322924000, 332150708, "es", true)).toContain("97,2 %");
  expect(spendingMessage(120, 100, "en", false)).toContain("120%");
  expect(spendingMessage(0, 100, "es", false)).toContain("0 %");
  expect(spendingMessage(100, 0, "es", true)).not.toContain("%");
  expect(spendingMessage(0, 0, "en", false)).toContain("No income");
});
