// Códigos permitidos. Ningún evento lleva texto libre: lo que no está aquí
// no se puede registrar.

export const ROUTES = [
  "/",
  "/transactions",
  "/categories",
  "/recurring",
  "/settings",
  "/plan",
  "/plan/edit",
  "/plan/savings",
  "/plan/report",
  "/plan/credits",
  "/plan/budget",
  "/plan/tasks",
] as const;
export type Route = (typeof ROUTES)[number];

/** Valores de data-action. "other" es cualquier otro clic permitido. */
export const CLICKS = [
  "other",
  "nav_home",
  "nav_transactions",
  "nav_plan",
  "nav_categories",
  "nav_recurring",
  "nav_report",
  "nav_settings",
  "nav_more",
  "nav_toggle",
  "add_open",
  "voice_toggle",
  "save_submit",
] as const;
export type ClickAction = (typeof CLICKS)[number];

/** Resultados reales de una operación, nunca deducidos de un clic. */
export const FLOWS = [
  "add_open",
  "voice_start",
  "voice_success",
  "voice_failed",
  "manual_start",
  "save_pending",
  "save_success",
  "save_failed",
] as const;
export type FlowAction = (typeof FLOWS)[number];

export const DEVICES = ["mobile", "tablet", "desktop"] as const;
export type Device = (typeof DEVICES)[number];

/** Indicios (rage, dead) y errores de JavaScript, sin su texto. */
export const SIGNALS = [
  "rage_click",
  "dead_click",
  "error_script",
  "error_chunk",
  "error_network",
  "error_unknown",
] as const;
export type SignalCode = (typeof SIGNALS)[number];

/** Respuestas a una sugerencia, siempre con su regla y versión. */
export const SUGGESTIONS = [
  "suggestion_shown",
  "suggestion_accepted",
  "suggestion_dismissed",
] as const;

export const SURFACES = ["content", "nav", "dock", "dialog"] as const;
export type Surface = (typeof SURFACES)[number];
export const LAYOUTS = ["narrow", "wide"] as const;
export type Layout = (typeof LAYOUTS)[number];
