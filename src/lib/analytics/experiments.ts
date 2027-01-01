import { z } from "zod";
import type { ActiveRule } from "./rule-admin";
import { ruleId } from "./rule-schema";

export type Variant = "A" | "B";

/**
 * Añade el grupo sorteado. Sin grupo (sin permiso, en pausa o con fallo) la
 * regla no llega al dispositivo y todo sigue como siempre.
 */
export async function withVariants(
  rules: ActiveRule[],
  assign: (experiment: string) => Promise<Variant | null>,
): Promise<ActiveRule[]> {
  const ready = await Promise.all(
    rules.map(async (rule) => {
      if (!rule.experiment) return rule;
      const variant = await assign(rule.experiment).catch(() => null);
      return variant && { ...rule, variant };
    }),
  );
  return ready.filter((rule) => rule !== null);
}

export const experimentCommand = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("start"),
    rule: ruleId,
    version: z.int().min(1),
    baseline: z.number().gt(0).lt(1),
    minEffect: z.number().gt(0).lt(1),
    days: z.int().min(7).max(28),
  }),
  z.strictObject({ op: z.literal("stop"), id: z.guid() }),
]);
export type ExperimentCommand = z.infer<typeof experimentCommand>;

const count = z.int().min(0);
// Mientras corre solo llegan las exposiciones.
const group = z.object({
  exposed: count,
  saved: count.optional(),
  errors: count.optional(),
});
export const experimentsSchema = z.array(
  z.object({
    id: z.guid(),
    rule: z.string(),
    version: count,
    status: z.enum(["running", "paused", "closed"]),
    reason: z.enum(["errors", "ended", "manual"]).nullable(),
    baseline: z.number(),
    minEffect: z.number(),
    sample: count,
    startsAt: z.string(),
    endsAt: z.string(),
    stats: z.object({ a: group, b: group }).nullable(),
  }),
);
export type Experiment = z.infer<typeof experimentsSchema>[number];
