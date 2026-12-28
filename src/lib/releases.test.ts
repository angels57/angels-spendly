import { expect, it } from "vitest";
import { version } from "../../package.json";
import { releases, isNewer } from "./releases";
it("keeps the published version and history in sync", () => {
  expect(releases[0].version).toBe(version);
  releases
    .slice(1)
    .forEach((r, i) =>
      expect(isNewer(releases[i].version, r.version)).toBe(true),
    );
});
it("compares numeric versions without offering downgrades", () => {
  expect(isNewer("0.10.0", "0.9.1")).toBe(true);
  for (const v of ["0.1.9", "0.2.0", "unknown"])
    expect(isNewer(v, "0.2.0")).toBe(false);
});
