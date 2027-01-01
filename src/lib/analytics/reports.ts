import { z } from "zod";
import { DEVICES, FLOWS, ROUTES } from "./catalog";

const DAY_MS = 86_400_000;
// Colombia no cambia de hora.
const BOGOTA_MS = 5 * 3_600_000;

const day = z.iso.date();
const release = z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/);

/** Lo que elige la persona: días de Bogotá, ambos incluidos. */
export type Filters = {
  from: string;
  until: string;
  release?: string;
  device?: (typeof DEVICES)[number];
  route?: (typeof ROUTES)[number];
};

const bogotaDay = (ms: number) =>
  new Date(ms - BOGOTA_MS).toISOString().slice(0, 10);

export function readFilters(
  params: Record<string, unknown>,
  now = Date.now(),
): Filters {
  const read = <T>(schema: z.ZodType<T>, name: string) =>
    schema.safeParse(params[name]).data;
  const days = [
    read(day, "from") ?? bogotaDay(now - 6 * DAY_MS),
    read(day, "until") ?? bogotaDay(now),
  ].sort();
  const filters: Filters = { from: days[0], until: days[1] };
  const version = read(release, "release");
  const device = read(z.enum(DEVICES), "device");
  const route = read(z.enum(ROUTES), "route");
  return {
    ...filters,
    ...(version && { release: version }),
    ...(device && { device }),
    ...(route && { route }),
  };
}

/** Límites UTC para la consulta: inicio incluido, fin excluido. */
export function dayRange(from: string, until: string) {
  const start = (value: string) => Date.parse(value) + BOGOTA_MS;
  return {
    from: new Date(start(from)).toISOString(),
    to: new Date(start(until) + DAY_MS).toISOString(),
  };
}

/** Null («Sin datos») cuando no hay a quién medir. */
export const rate = (part: number, total: number) =>
  total ? part / total : null;

const count = z.number().int().min(0);
export const countsSchema = z.object({
  sessions: count,
  events: count,
  clicks: count,
  activeMs: count,
  starts: count,
  voice: count,
  heard: count,
  voiceSaved: count,
  voiceFailures: count,
  voiceFailedSessions: count,
  manualAfterVoice: count,
  saved: count,
  pending: count,
  saveFailures: count,
  signals: z.array(
    z.object({
      code: z.string(),
      target: z.string().nullable(),
      total: count,
      sessions: count,
    }),
  ),
  releases: z.array(
    z.object({
      release: z.string(),
      sessions: count,
      starts: count,
      voice: count,
      voiceSaved: count,
      manualAfterVoice: count,
      saved: count,
    }),
  ),
});
export type Counts = z.infer<typeof countsSchema>;

export function summary(counts: Counts) {
  return { ...counts, rate: rate(counts.saved, counts.starts) };
}
export type Summary = ReturnType<typeof summary>;

export const sessionsSchema = z.array(
  z.object({
    sessionId: z.guid(),
    startedAt: z.string(),
    endedAt: z.string(),
    release: z.string(),
    device: z.string(),
    clicks: count,
    activeMs: count,
    voiceFailures: count,
    saved: z.boolean(),
    pending: z.boolean(),
  }),
);
export type SessionRow = z.infer<typeof sessionsSchema>[number];

export const pathsSchema = z.array(
  z.array(
    z.object({
      seq: count,
      at: z.string(),
      route: z.enum(ROUTES),
      kind: z.enum(["page_view", "flow"]),
      action: z.enum(["view", ...FLOWS]),
    }),
  ),
);

export const heatmapSchema = z.object({
  cells: z.array(z.object({ x: count, y: count, clicks: count })),
  hidden: count,
});
export type Heat = z.infer<typeof heatmapSchema>;

export const timelineSchema = z.array(
  z.object({
    id: z.guid(),
    seq: count,
    at: z.string(),
    route: z.string(),
    kind: z.string(),
    action: z.string(),
    release: z.string(),
    locale: z.string(),
    device: z.string(),
    activeMs: count.nullable(),
    target: z.string().nullable(),
  }),
);
export type TimelineRow = z.infer<typeof timelineSchema>[number];
