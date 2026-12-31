import { expect, test } from "vitest";
import { cacheable } from "../../../scripts/offline-shell.mjs";
test("Arranque en frío", () => {
  expect(cacheable("/api/offline/home")).toBe(false);
  expect(cacheable("/es/offline")).toBe(true);
  expect(cacheable("/es")).toBe(false);
});
