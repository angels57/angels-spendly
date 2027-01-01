import type { EventV1 } from "./schema";

/** UUID v4 determinista para pruebas. */
export const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const START = Date.parse("2027-01-01T12:00:00.000Z");

/** Evento sintético: seq hace también de identificador y de segundo. */
export function event(
  seq: number,
  change: Partial<Record<string, unknown>> = {},
): EventV1 {
  return {
    v: 1,
    id: uuid(1000 + seq),
    sessionId: uuid(1),
    viewId: uuid(2),
    seq,
    at: new Date(START + seq * 1000).toISOString(),
    route: "/",
    kind: "click",
    action: "add_open",
    release: "1.9.0",
    locale: "es",
    device: "mobile",
    ...change,
  } as EventV1;
}
