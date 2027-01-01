import { expect, it } from "vitest";
import { dayRange, rate, readFilters, summary } from "./reports";

const empty = {
  sessions: 0,
  events: 0,
  clicks: 0,
  activeMs: 0,
  starts: 0,
  voice: 0,
  heard: 0,
  voiceSaved: 0,
  voiceFailures: 0,
  voiceFailedSessions: 0,
  manualAfterVoice: 0,
  saved: 0,
  pending: 0,
  saveFailures: 0,
  signals: [],
  releases: [],
};

it("dos inicios y un guardado son la mitad", () => {
  const twoStartsOneSave = { ...empty, sessions: 2, starts: 2, saved: 1 };
  expect(summary(twoStartsOneSave)).toMatchObject({
    starts: 2,
    saved: 1,
    rate: 0.5,
  });
});

it("sin denominador no hay tasa, ni cero ni infinito", () => {
  expect(rate(0, 0)).toBeNull();
  expect(summary(empty).rate).toBeNull();
  expect(rate(0, 4)).toBe(0);
});

it("los días se muestran en Bogotá y se consultan en UTC", () => {
  expect(dayRange("2027-01-01", "2027-01-01")).toEqual({
    from: "2027-01-01T05:00:00.000Z",
    to: "2027-01-02T05:00:00.000Z",
  });
});

it("ignora filtros que no existen y ordena fechas invertidas", () => {
  const now = Date.parse("2027-01-10T03:00:00Z"); // todavía es día 9 en Bogotá
  expect(readFilters({}, now)).toMatchObject({
    from: "2027-01-03",
    until: "2027-01-09",
  });
  expect(
    readFilters(
      {
        from: "2027-01-08",
        until: "2027-01-02",
        device: "nevera",
        route: "/x?y",
        release: "1.9.0",
      },
      now,
    ),
  ).toEqual({
    from: "2027-01-02",
    until: "2027-01-08",
    release: "1.9.0",
  });
  expect(readFilters({ from: "2027-02-31" }, now).from).toBe("2027-01-03");
});
