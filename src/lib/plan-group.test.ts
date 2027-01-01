import { describe, expect, it } from "vitest";
import { planGroup, regroup } from "./plan-group";

describe("plan group of a category", () => {
  it("reads it in the same order as the report", () => {
    expect(planGroup("a", "needs", [])).toBe("needs");
    expect(planGroup("a", "needs", ["a"])).toBe("wants");
    expect(planGroup("a", "obligations", ["a"])).toBe("obligations");
    expect(planGroup("a", null, ["b"])).toBe("none");
  });
  it("keeps each category in a single group", () => {
    expect(regroup("a", "needs", ["a", "b"])).toEqual({
      reportGroup: "needs",
      wants: ["b"],
    });
    expect(regroup("a", "wants", ["b"])).toEqual({
      reportGroup: null,
      wants: ["b", "a"],
    });
    expect(regroup("a", "wants", ["a"]).wants).toEqual(["a"]);
    expect(regroup("a", "none", ["b"])).toEqual({
      reportGroup: null,
      wants: ["b"],
    });
  });
});
