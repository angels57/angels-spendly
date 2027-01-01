import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { rate, type Counts } from "./reports";

const MIN_GROUP = 10;

/** value: proporción del grupo. group: sesiones que lo forman. */
export type Metric = { id: string; value: number; group: number };
export type AggregateReport = Metric[];

/** Solo proporciones de grupos grandes. Sin recorridos ni identificadores. */
export function aggregate(counts: Counts): AggregateReport {
  const metric = (id: string, part: number, group: number) => ({
    id,
    value: Math.round((rate(part, group) ?? 0) * 1000) / 1000,
    group,
  });
  return [
    metric("saved", counts.saved, counts.starts),
    metric("voice", counts.voice, counts.starts),
    metric("voice_saved", counts.voiceSaved, counts.voice),
    metric("voice_failed", counts.voiceFailedSessions, counts.voice),
    metric("voice_to_manual", counts.manualAfterVoice, counts.voice),
    ...counts.signals
      // Aquí el grupo es quien vio la señal, no todas las sesiones.
      .filter((signal) => signal.sessions >= MIN_GROUP)
      .map(({ code, target, sessions }) =>
        metric(target ? `${code}:${target}` : code, sessions, counts.sessions),
      ),
    ...counts.releases.map((r) =>
      metric(`saved@${r.release}`, r.saved, r.starts),
    ),
    ...counts.releases.map((r) =>
      metric(`voice_saved@${r.release}`, r.voiceSaved, r.voice),
    ),
  ].filter(({ group }) => group >= MIN_GROUP);
}

const insight = z.strictObject({
  kind: z.enum(["observation", "hypothesis", "test"]),
  metric: z.string(),
  // Sin cifras: las escribe la app desde la base de datos.
  text: z.string().min(1).max(300).regex(/^\D+$/),
});
export const insightsSchema = z.array(insight).min(1).max(9);
export type Insight = z.infer<typeof insight>;

/** Una sola métrica inventada invalida toda la respuesta. */
export function parseInsights(data: unknown, ids: string[]): Insight[] | null {
  const parsed = insightsSchema.safeParse(data);
  if (!parsed.success) return null;
  return parsed.data.every(({ metric }) => ids.includes(metric))
    ? parsed.data
    : null;
}

export type Ask = (report: AggregateReport) => Promise<unknown>;

/** Null: se muestra el resumen local. */
export async function generateInsights(
  report: AggregateReport,
  ask: Ask,
): Promise<Insight[] | null> {
  if (!report.length) return null;
  try {
    return parseInsights(
      await ask(report),
      report.map(({ id }) => id),
    );
  } catch {
    return null;
  }
}

const INSTRUCTIONS = `You review aggregate usage metrics of a personal expense app.
Input: JSON list of {id, value, group}. value is a proportion from 0 to 1 and group is the number of sessions.
Metrics: saved and voice are shares of sessions that opened the entry form. voice_saved, voice_failed and voice_to_manual are shares of sessions that started voice. rage_click and dead_click are hints, not proven failures. error_ codes are app errors. "@x.y.z" limits a metric to that app version.
Return up to three items of each kind: observation (what the metric shows), hypothesis (a possible cause, stated as uncertain) and test (a reversible change to try).
Each item cites exactly one input id in "metric". Never write digits or numbers in "text": the app shows the figures. Do not claim causes as facts.`;

const LANGUAGE: Record<Locale, string> = { es: "Spanish", en: "English" };

export function askOpenAI({
  key,
  model,
  locale,
  send = (...args) => fetch(...args),
}: {
  key: string;
  model: string;
  locale: Locale;
  send?: (url: string, init: RequestInit) => Promise<Response>;
}): Ask {
  return async (report) => {
    const response = await send("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        store: false,
        max_output_tokens: 4_000,
        instructions: `${INSTRUCTIONS}\nWrite "text" in ${LANGUAGE[locale]}, in plain language.`,
        input: JSON.stringify(report),
        text: {
          format: {
            type: "json_schema",
            name: "insights",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["insights"],
              properties: {
                insights: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["kind", "metric", "text"],
                    properties: {
                      kind: {
                        type: "string",
                        enum: ["observation", "hypothesis", "test"],
                      },
                      metric: {
                        type: "string",
                        enum: report.map(({ id }) => id),
                      },
                      text: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) throw new Error(`openai_${response.status}`);
    const { output } = (await response.json()) as {
      output: { type: string; content?: { type: string; text?: string }[] }[];
    };
    const text = output
      .flatMap((item) => item.content ?? [])
      .find((part) => part.type === "output_text")?.text;
    return JSON.parse(text ?? "{}").insights;
  };
}
