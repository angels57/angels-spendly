import { z } from "zod";
import { FLOWS } from "./catalog";

/** Lo único que una regla puede hacer: ofrecer algo que la persona decide. */
export const RULE_ACTIONS = ["suggest_manual"] as const;
export type AllowedAction = (typeof RULE_ACTIONS)[number];

export const ruleId = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);

/** Lo que se edita. Cerrado: una clave desconocida invalida la regla. */
export const draftSchema = z
  .strictObject({
    when: z.strictObject({
      action: z.enum(FLOWS),
      count: z.int().min(1).max(20),
      minutes: z.int().min(1).max(60),
      /** Cualquiera de estos resultados vuelve la cuenta a cero. */
      reset: z.array(z.enum(FLOWS)).max(FLOWS.length),
    }),
    then: z.enum(RULE_ACTIONS),
    priority: z.int().min(0).max(100),
    cooldownMinutes: z.int().min(0).max(10_080),
    from: z.iso.datetime().optional(),
    until: z.iso.datetime().optional(),
  })
  .refine(({ from, until }) => !from || !until || from < until);
export type Draft = z.infer<typeof draftSchema>;

export const ruleSchema = draftSchema.safeExtend({
  id: ruleId,
  version: z.int().min(1),
});
export type Rule = z.infer<typeof ruleSchema>;
