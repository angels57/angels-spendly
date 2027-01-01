import { z } from "zod";
import { draftSchema, ruleId, ruleSchema, type Rule } from "./rule-schema";
import { evaluate, type RuleEvent } from "./rules";

const revision = z.int().min(0);

/** Lo que un administrador puede pedir. */
export const ruleCommand = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("save"),
    id: ruleId,
    draft: draftSchema,
    revision,
  }),
  z.strictObject({ op: z.literal("publish"), id: ruleId, revision }),
  z.strictObject({
    op: z.literal("activate"),
    id: ruleId,
    version: z.int().min(1).nullable(),
    revision,
  }),
  z.strictObject({ op: z.literal("switch"), on: z.boolean() }),
  z.strictObject({
    op: z.literal("simulate"),
    id: ruleId,
    draft: draftSchema,
  }),
]);
export type RuleCommand = z.infer<typeof ruleCommand>;

export const ruleAdminSchema = z.object({
  on: z.boolean(),
  rules: z.array(
    z.object({
      id: z.string(),
      // Un borrador antiguo puede no cumplir el contrato actual.
      draft: draftSchema.nullable().catch(null),
      revision,
      version: revision,
      active: z.int().nullable(),
    }),
  ),
  audit: z.array(
    z.object({
      rule: z.string().nullable(),
      op: z.string(),
      version: z.int().nullable(),
      at: z.string(),
      author: z.string().nullable(),
      mine: z.boolean(),
    }),
  ),
});
export type RuleAdmin = z.infer<typeof ruleAdminSchema>;

export function parseDraft(id: string, draft: unknown): Rule | null {
  const parsed = draftSchema.safeParse(draft);
  if (!parsed.success) return null;
  return ruleSchema.safeParse({ ...parsed.data, id, version: 1 }).data ?? null;
}

const activeRule = ruleSchema.safeExtend({
  experiment: z.guid().optional(),
  variant: z.enum(["A", "B"]).optional(),
});
export type ActiveRule = z.infer<typeof activeRule>;

/** La base guarda JSON: al cliente solo llega lo que cumple el contrato. */
export function activeRules(data: unknown): ActiveRule[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((rule) => activeRule.safeParse(rule).data ?? []);
}

/** En cuántas sesiones se habría cumplido la regla. No ejecuta nada. */
export function simulate(rule: Rule, sessions: RuleEvent[][]) {
  // La vigencia es futura: aquí se mide sobre el pasado.
  const open = { ...rule, from: undefined, until: undefined };
  const active = sessions.filter((session) => session.length);
  return {
    sessions: active.length,
    reached: active.filter((session) =>
      session.some(
        (event, i) =>
          event.action === rule.when.action &&
          evaluate(open, session.slice(0, i + 1), Date.parse(event.at)).length,
      ),
    ).length,
  };
}
