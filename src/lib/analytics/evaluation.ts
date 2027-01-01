type Group = { exposed: number; saved: number };
export type TrialStats = { sample: number; a: Group; b: Group };
/** El grupo que conviene, empate, o sin datos suficientes para decidir. */
export type TrialResult = "A" | "B" | "tie" | "inconclusive";

// Alfa bilateral 0,05 y potencia 80 %.
const Z_ALPHA = 1.959964;
const Z_POWER = 0.841621;

/** Cuentas por grupo para detectar el efecto. Null si no tiene sentido. */
export function sampleSize(baseline: number, effect: number) {
  const target = baseline + effect;
  if (!(baseline > 0 && effect > 0 && target < 1)) return null;
  const mean = (baseline + target) / 2;
  const spread =
    Z_ALPHA * Math.sqrt(2 * mean * (1 - mean)) +
    Z_POWER * Math.sqrt(baseline * (1 - baseline) + target * (1 - target));
  return Math.ceil((spread / effect) ** 2);
}

/** B menos A, con intervalo de confianza del 95 %. */
export function difference({ a, b }: Pick<TrialStats, "a" | "b">) {
  if (!a.exposed || !b.exposed) return null;
  const pa = a.saved / a.exposed;
  const pb = b.saved / b.exposed;
  const margin =
    Z_ALPHA *
    Math.sqrt((pa * (1 - pa)) / a.exposed + (pb * (1 - pb)) / b.exposed);
  const value = pb - pa;
  return { value, low: value - margin, high: value + margin };
}

/** Se llama una vez, al cierre. Solo recomienda: no publica nada. */
export function evaluateTrial(stats: TrialStats): TrialResult {
  const gap = difference(stats);
  if (!gap || Math.min(stats.a.exposed, stats.b.exposed) < stats.sample)
    return "inconclusive";
  if (gap.low > 0) return "B";
  return gap.high < 0 ? "A" : "tie";
}
