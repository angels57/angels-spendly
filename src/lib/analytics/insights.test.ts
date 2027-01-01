import { expect, it, vi } from "vitest";
import {
  aggregate,
  askOpenAI,
  generateInsights,
  parseInsights,
} from "./insights";
import type { Counts } from "./reports";

const counts = (sessions: number): Counts => ({
  sessions,
  events: sessions * 9,
  clicks: sessions * 3,
  activeMs: 0,
  starts: sessions,
  voice: sessions,
  heard: 0,
  voiceSaved: Math.floor(sessions / 2),
  voiceFailures: 3,
  voiceFailedSessions: 1,
  manualAfterVoice: 1,
  saved: sessions,
  pending: 0,
  saveFailures: 0,
  signals: [
    { code: "rage_click", target: "nav_home", total: 50, sessions: 9 },
    { code: "dead_click", target: "add_open", total: 50, sessions: 10 },
  ],
  releases: [
    {
      release: "1.9.0",
      sessions,
      starts: 9,
      voice: 9,
      voiceSaved: 1,
      manualAfterVoice: 1,
      saved: 9,
    },
  ],
});
const good = [
  {
    kind: "observation",
    metric: "voice_saved",
    text: "La mitad de quienes usan la voz termina guardando.",
  },
];

it("con menos de 10 sesiones no se consulta al proveedor", async () => {
  async function providerCallsForSessions(n: number) {
    const ask = vi.fn(async () => good);
    await generateInsights(aggregate(counts(n)), ask);
    return ask.mock.calls.length;
  }
  expect(await providerCallsForSessions(9)).toBe(0);
  expect(await providerCallsForSessions(10)).toBe(1);
});

it("solo salen proporciones de grupos de 10 o más", () => {
  const report = aggregate(counts(20));
  const ids = report.map((metric) => metric.id);
  expect(ids).toContain("voice_saved");
  expect(ids).toContain("dead_click:add_open");
  expect(ids).not.toContain("rage_click:nav_home");
  expect(ids.some((id) => id.includes("1.9.0"))).toBe(false);
  expect(report.every((metric) => metric.group >= 10)).toBe(true);
});

it("proveedor caído, sin cuota o con métricas inventadas: resumen local", async () => {
  const report = aggregate(counts(20));
  const cases = [
    async () => {
      throw new Error("down");
    },
    async () => [{ ...good[0], metric: "inventada" }],
    async () => "texto",
    async () => [],
  ];
  for (const ask of cases)
    expect(await generateInsights(report, ask)).toBeNull();
  expect(await generateInsights(report, async () => good)).toEqual(good);
});

it("las cifras las pone la app, nunca el modelo", () => {
  const ids = ["voice_saved"];
  expect(parseInsights(good, ids)).toEqual(good);
  for (const text of ["Falla el 40 %", "", "x".repeat(301)])
    expect(parseInsights([{ ...good[0], text }], ids)).toBeNull();
  expect(parseInsights([{ ...good[0], sql: "x" }], ids)).toBeNull();
});

it("envía solo métricas y no deja estado en el proveedor", async () => {
  const send = vi.fn(async (...args: [string, RequestInit]) => {
    void args;
    return Response.json({
      output: [
        { type: "reasoning" },
        {
          type: "message",
          content: [
            { type: "output_text", text: JSON.stringify({ insights: good }) },
          ],
        },
      ],
    });
  });
  const ask = askOpenAI({ key: "k", model: "m", locale: "es", send });
  expect(await ask([{ id: "voice_saved", value: 0.5, group: 20 }])).toEqual(
    good,
  );
  const body = JSON.parse(send.mock.calls[0][1].body as string);
  expect(body).toMatchObject({ model: "m", store: false });
  expect(JSON.parse(body.input)).toEqual([
    { id: "voice_saved", value: 0.5, group: 20 },
  ]);
  const quota = askOpenAI({
    key: "k",
    model: "m",
    locale: "es",
    send: async () => new Response("{}", { status: 429 }),
  });
  await expect(quota([])).rejects.toThrow();
});
