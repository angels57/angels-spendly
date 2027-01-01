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
