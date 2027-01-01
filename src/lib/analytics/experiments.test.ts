import { expect, it, vi } from "vitest";
import { withVariants } from "./experiments";
import { START, uuid } from "./fixtures.test-support";
import { createAdvisor } from "./personalization";
import type { ActiveRule } from "./rule-admin";
import type { EventV1 } from "./schema";

const rule: ActiveRule = {
  id: "manual_after_voice",
  version: 1,
  when: { action: "voice_failed", count: 1, minutes: 10, reset: [] },
  then: "suggest_manual",
  priority: 10,
  cooldownMinutes: 0,
};

it("una regla en experimento necesita grupo: sin él, se comporta como control", async () => {
  const trial = { ...rule, id: "trial", experiment: uuid(5) };
  const assign = vi.fn(async () => "B" as const);
  expect(await withVariants([rule, trial], assign)).toEqual([
    rule,
    { ...trial, variant: "B" },
  ]);
  expect(assign).toHaveBeenCalledExactlyOnceWith(uuid(5));
  expect(await withVariants([trial], async () => null)).toEqual([]);
  expect(
    await withVariants([trial], async () => {
      throw new Error("down");
    }),
  ).toEqual([]);
});

it("no hay exposición antes del punto de decisión, en ninguno de los grupos", () => {
  for (const variant of ["A", "B"] as const) {
    const a = createAdvisor({
      storage: () => ({
        getItem: () => null,
        setItem() {},
        removeItem() {},
      }),
      now: () => START,
    });
    a.start([{ ...rule, experiment: uuid(5), variant }]);
    expect(a.claim()).toBe(false);
    a.observe({
      v: 1,
      id: uuid(1),
      sessionId: uuid(2),
      viewId: uuid(3),
      seq: 0,
      at: new Date(START).toISOString(),
      route: "/",
      release: "1.9.0",
      locale: "es",
      device: "mobile",
      kind: "flow",
      action: "voice_failed",
    } satisfies EventV1);
    expect(a.offer()).toMatchObject({ variant });
    expect(a.claim()).toBe(true);
    expect(a.claim()).toBe(false);
  }
});
