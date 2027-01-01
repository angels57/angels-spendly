import type { Locale } from "./config";

const es = {
  section: "Mejorar la app",
  capture: "Compartir datos de uso",
  captureHint:
    "Registra qué pantallas abres, qué botones tocas y si un guardado falla. Nunca incluye importes, notas, nombres, audio ni lo que dictas. Se guarda con tu cuenta durante 30 días. Solo aplica a este dispositivo.",
  failed: "No se pudo guardar. Inténtalo otra vez.",
  offFailed:
    "Ya no se registra nada en este dispositivo. Se confirmará con el servidor cuando haya conexión.",
};

const en: typeof es = {
  section: "Improve the app",
  capture: "Share usage data",
  captureHint:
    "Records which screens you open, which buttons you tap and whether a save fails. It never includes amounts, notes, names, audio or what you dictate. It is kept with your account for 30 days. Applies to this device only.",
  failed: "Could not save. Try again.",
  offFailed:
    "Nothing is recorded on this device anymore. The server will confirm it when you are back online.",
};

export const analyticsText: Record<Locale, typeof es> = { es, en };
