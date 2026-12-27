import { test, expect } from "vitest";
import { nextAction } from "./next-action";
test("prioritizes imminent bills, closing, missing pay, remaining savings and completed tasks", () => {
  const day = "2027-01-22",
    end = "2027-01-31";
  const bill = { day: "2027-01-23", label: "Claro", cents: 3890000 };
  expect(nextAction(day, end, [bill], ["income"], 0).type).toBe("due");
  expect(
    nextAction("2027-01-30", end, [], ["report", "savings"], 100).type,
  ).toBe("report");
  expect(
    nextAction("2027-01-20", end, [bill], ["income", "savings"], 50),
  ).toEqual({ type: "task", id: "income" });
  expect(nextAction(day, end, [], ["needs", "savings"], 50)).toEqual({
    type: "save",
    savings: 50,
  });
  expect(nextAction(day, end, [], [], 0).type).toBe("done");
});
