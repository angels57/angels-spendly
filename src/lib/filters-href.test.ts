import { expect, it } from "vitest";
import { filtersHref } from "./filters-href";

const base = { month: "2026-12", q: "", category: "" };
it("keeps the view by category when the month changes", () => {
  expect(filtersHref({ ...base, view: "categories" })).toBe(
    "/transactions?month=2026-12&view=categories",
  );
});
it("leaves that view to show the movements of a category", () => {
  expect(filtersHref({ ...base, category: "none", view: "categories" })).toBe(
    "/transactions?month=2026-12&category=none",
  );
});
