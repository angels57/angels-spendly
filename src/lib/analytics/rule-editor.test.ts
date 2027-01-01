import { expect, it } from "vitest";
import { event, START, uuid } from "./fixtures.test-support";
import { activeRules, parseDraft, simulate } from "./rule-admin";

const draft = {
  when: {
    action: "voice_failed",
    count: 3,
    minutes: 10,
    reset: ["voice_success"],
  },
  then: "suggest_manual",
  priority: 10,
  cooldownMinutes: 60,
};
const session = (n: number, ...actions: string[]) =>
  actions.map((action, seq) =>
    event(seq, {
      kind: "flow",
      action,
      sessionId: uuid(n),
      at: new Date(START + seq * 1000).toISOString(),
    }),
  );

it("simular cuenta sesiones alcanzadas, aunque después se recuperen", () => {
  const fail = "voice_failed";
  expect(
    simulate(parseDraft("r", draft)!, [
      session(1, fail, fail, fail, "voice_success"),
      session(2, fail, fail),
      session(3, fail, fail, "voice_success", fail),
      [],
    ]),
  ).toEqual({ sessions: 3, reached: 1 });
});

it("un borrador fuera del contrato no se guarda", () => {
  expect(parseDraft("r", draft)).toMatchObject({ id: "r", version: 1 });
  expect(parseDraft("r", { ...draft, then: "pay" })).toBeNull();
  expect(parseDraft("../r", draft)).toBeNull();
  expect(parseDraft("r", { ...draft, url: "https://x.co" })).toBeNull();
});

it("la configuración activa descarta lo que no reconoce", () => {
  const good = { ...draft, id: "r", version: 2 };
  expect(activeRules([good, { ...good, then: "pay" }, null])).toEqual([good]);
  expect(activeRules("x")).toEqual([]);
});
