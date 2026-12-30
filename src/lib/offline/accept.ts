import { after } from "next/server";
import { z } from "zod";
import { sendBudgetAlert } from "@/lib/push/budget";
import { currencySchema, transactionInputSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Operation } from "./model";

export type Receipt = {
  id: string;
  status: "accepted" | "duplicate" | "conflict" | "invalid";
};
export class ForbiddenScope extends Error {}

const base = z.strictObject({
  id: z.uuid(),
  scope: z.strictObject({
    userId: z.uuid(),
    listId: z.uuid(),
    currency: currencySchema,
  }),
  day: z.iso.date(),
  createdAt: z.int().nonnegative(),
});
const operation = z.discriminatedUnion("type", [
  base.extend({
    type: z.literal("tx"),
    source: z.enum(["manual", "text", "voice"]),
    input: transactionInputSchema.strict(),
  }),
  base.extend({
    type: z.literal("loan"),
    dependsOn: z.uuid().optional(),
    input: z.strictObject({
      person: z.string().trim().min(1).max(80),
      borrowed: z.boolean(),
      cents: z.int().positive().max(999999999999),
      due: z.iso.date().optional(),
      loan: z.uuid().optional(),
    }),
  }),
]);

export async function accept(userId: string, op: Operation): Promise<Receipt> {
  const result = operation.safeParse(op);
  if (!result.success)
    return { id: z.uuid().safeParse(op?.id).data ?? "", status: "invalid" };
  const data = result.data;
  const { id, scope } = data;
  if (
    scope.userId !== userId ||
    (data.type === "tx" && data.input.currency !== scope.currency)
  )
    throw new ForbiddenScope();
  if (data.type === "loan") {
    const { due, loan } = data.input;
    if (
      (due && (loan || due < data.day)) ||
      loan === id ||
      (data.dependsOn && data.dependsOn !== loan)
    )
      return { id, status: "invalid" };
  }

  const db = await createClient();
  const { data: status, error } = await db.rpc("offline_accept", {
    p_op: data,
  });
  if (error) throw error;
  if (status === "forbidden") throw new ForbiddenScope();
  if (
    status !== "accepted" &&
    status !== "duplicate" &&
    status !== "invalid" &&
    status !== "conflict"
  )
    throw new Error("offline_receipt");
  if (status === "accepted" && data.type === "tx") {
    const { categoryId, date, currency } = data.input;
    if (categoryId)
      after(() => sendBudgetAlert(db, categoryId, date, currency));
  }
  return { id, status };
}
