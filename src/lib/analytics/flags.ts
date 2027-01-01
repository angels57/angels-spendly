import "server-only";

// Cada entrega se apaga por separado. Sin configurar, todo está apagado.
export type Feature =
  | "capture"
  | "friction"
  | "admin"
  | "heatmap"
  | "rules"
  | "personalization"
  | "insights"
  | "experiments";

export function featureOn(feature: Feature) {
  return (process.env.ANALYTICS_FEATURES ?? "")
    .split(",")
    .some((name) => name.trim() === feature);
}
