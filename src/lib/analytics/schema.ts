import { z } from "zod";
import { ruleId } from "./rule-schema";
import { LOCALES, splitLocale } from "@/i18n/config";
import {
  CLICKS,
  DEVICES,
  FLOWS,
  LAYOUTS,
  ROUTES,
  SIGNALS,
  SUGGESTIONS,
  SURFACES,
  type Route,
} from "./catalog";

const base = {
  v: z.literal(1),
  id: z.uuid(),
  sessionId: z.uuid(),
  viewId: z.uuid(),
  seq: z.int().min(0).max(1_000_000),
  at: z.iso.datetime(),
  route: z.enum(ROUTES),
  release: z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/),
  locale: z.enum(LOCALES),
  device: z.enum(DEVICES),
};

// strictObject: una clave que no está en el contrato invalida el lote.
export const eventV1 = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base,
    kind: z.literal("click"),
    action: z.enum(CLICKS),
    cellX: z.int().min(0).max(19).optional(),
    cellY: z.int().min(0).max(39).optional(),
    surface: z.enum(SURFACES).optional(),
    layout: z.enum(LAYOUTS).optional(),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("signal"),
    action: z.enum(SIGNALS),
    target: z.enum(CLICKS).optional(),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("suggestion"),
    action: z.enum(SUGGESTIONS),
    rule: ruleId,
    ruleVersion: z.int().min(1),
  }),
  // Punto de decisión de un experimento, también si no se muestra nada.
  z.strictObject({
    ...base,
    kind: z.literal("experiment"),
    action: z.literal("exposure"),
    rule: ruleId,
    ruleVersion: z.int().min(1),
    experiment: z.guid(),
    variant: z.enum(["A", "B"]),
  }),
  z.strictObject({ ...base, kind: z.literal("flow"), action: z.enum(FLOWS) }),
  z.strictObject({
    ...base,
    kind: z.literal("page_view"),
    action: z.literal("view"),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("active_time"),
    action: z.literal("active"),
    activeMs: z.int().min(0).max(86_400_000),
  }),
]);
export type EventV1 = z.infer<typeof eventV1>;

export const MAX_BATCH = 20;
export const batch = z.strictObject({
  events: z.array(eventV1).min(1).max(MAX_BATCH),
});

/** "/es/plan" → "/plan". Null fuera del catálogo: esa página no se observa. */
export function canonicalRoute(pathname: string): Route | null {
  const { path } = splitLocale(pathname);
  return ROUTES.find((route) => route === path) ?? null;
}
