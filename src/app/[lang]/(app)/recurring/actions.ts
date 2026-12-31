"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getActiveList, getCurrentUser } from "@/lib/data";
import { asCurrencyCode, fromCents, toCents } from "@/lib/money";
import {
  currencySchema,
  recurringInputSchema,
  type RecurringInput,
} from "@/lib/schemas";
import { toErrorCode, type ErrorCode } from "@/i18n/errors";
import { createClient } from "@/lib/supabase/server";

type Result =
  { ok: true; generated?: number } | { ok: false; error: ErrorCode };

function invalid(error: z.ZodError): Result {
  return {
    ok: false,
    error: toErrorCode(error.issues[0]?.message),
  };
}

export async function createRecurring(input: RecurringInput): Promise<Result> {
  await getCurrentUser();
  const parsed = recurringInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const list = await getActiveList();
  const supabase = await createClient();
  // La primera fecha la calcula la base, con la misma regla que las demás:
  // en una quincena puede no ser la de inicio.
  const { data: firstRun, error: firstRunError } = await supabase.rpc(
    "recurrence_date",
    {
      p_start: parsed.data.startDate,
      p_frequency: parsed.data.frequency,
      p_n: 0,
      p_first_day: parsed.data.firstDay ?? undefined,
      p_second_day: parsed.data.secondDay ?? undefined,
    },
  );
  if (firstRunError) {
    return { ok: false, error: "recurring_create_failed" };
  }
  const { error } = await supabase.from("recurring_transactions").insert({
    list_id: list.id,
    kind: parsed.data.kind,
    category_id: parsed.data.categoryId,
    amount: fromCents(parsed.data.amountCents),
    currency: parsed.data.currency,
    note: parsed.data.note,
    frequency: parsed.data.frequency,
    start_date: parsed.data.startDate,
    end_date: parsed.data.endDate,
    first_day: parsed.data.firstDay,
    second_day: parsed.data.secondDay,
    next_run: firstRun,
  });
  if (error) return { ok: false, error: "recurring_create_failed" };

  // Si empieza hoy o en el pasado, crea ya los movimientos pendientes en
  // vez de esperar a la tarea diaria.
  const { data: generated, error: genError } = await supabase.rpc(
    "generate_recurring",
    { p_list_id: list.id },
  );
  if (genError) {
    return {
      ok: false,
      error: "recurring_not_generated",
    };
  }

  refresh();
  return { ok: true, generated: generated ?? 0 };
}

// Solo cambia lo que afecta a los próximos movimientos. Frecuencia e
// inicio definen el calendario: para cambiarlos, se crea otro recurrente.
const recurringUpdateSchema = z.object({
  amountCents: z.int().positive().max(9_999_999_999),
  currency: currencySchema,
  kind: z.enum(["expense", "income"]),
  categoryId: z.uuid().nullable(),
  note: z.string().trim().min(1).max(200),
  endDate: z.iso.date().nullable(),
});

export type RecurringUpdate = z.infer<typeof recurringUpdateSchema>;

export async function updateRecurring(
  id: string,
  input: RecurringUpdate,
): Promise<Result> {
  await getCurrentUser();
  const parsed = recurringUpdateSchema.safeParse(input);
  if (!z.uuid().safeParse(id).success || !parsed.success) {
    return { ok: false, error: "check_data" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_transactions")
    .update({
      kind: parsed.data.kind,
      category_id: parsed.data.categoryId,
      amount: fromCents(parsed.data.amountCents),
      currency: parsed.data.currency,
      note: parsed.data.note,
      end_date: parsed.data.endDate,
    })
    .eq("id", id)
    .select("id");
  if (error?.code === "23514") {
    return {
      ok: false,
      error: "end_before_start",
    };
  }
  if (error || data.length === 0) {
    return { ok: false, error: "recurring_save_failed" };
  }

  refresh();
  return { ok: true };
}

export type DeletedRecurring = {
  id: string;
  input: RecurringInput;
  generatedCount: number;
  nextRun: string;
  /** Movimientos que ya había generado (al borrar quedan sueltos). */
  transactionIds: string[];
};

export async function deleteRecurring(
  id: string,
): Promise<
  { ok: true; data: DeletedRecurring } | { ok: false; error: ErrorCode }
> {
  await getCurrentUser();
  if (!z.uuid().safeParse(id).success) {
    return { ok: false, error: "invalid_recurring" };
  }

  // Se guarda lo necesario para deshacer. Los movimientos ya generados se
  // conservan (recurring_id → null).
  const supabase = await createClient();
  async function linkedIds() {
    const ids: string[] = [];
    for (;;) {
      const { data, error } = await supabase
        .from("transactions")
        .select("id")
        .eq("recurring_id", id)
        .order("id")
        .range(ids.length, ids.length + 499);
      if (error) return null;
      ids.push(...data.map((row) => row.id));
      if (data.length < 500) return ids;
    }
  }
  const [rule, transactionIds] = await Promise.all([
    supabase
      .from("recurring_transactions")
      .select(
        "amount, kind, currency, category_id, note, frequency, start_date, end_date, first_day, second_day, generated_count, next_run",
      )
      .eq("id", id)
      .maybeSingle(),
    linkedIds(),
  ]);
  if (rule.error || !rule.data || !transactionIds) {
    return { ok: false, error: "recurring_delete_failed" };
  }

  const { data, error } = await supabase
    .from("recurring_transactions")
    .delete()
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) {
    return { ok: false, error: "recurring_delete_failed" };
  }

  refresh();
  const r = rule.data;
  return {
    ok: true,
    data: {
      id,
      input: {
        amountCents: toCents(r.amount),
        currency: asCurrencyCode(r.currency),
        kind: r.kind,
        categoryId: r.category_id,
        note: r.note,
        frequency: r.frequency,
        startDate: r.start_date,
        endDate: r.end_date,
        firstDay: r.first_day,
        secondDay: r.second_day,
      },
      generatedCount: r.generated_count,
      nextRun: r.next_run,
      transactionIds,
    },
  };
}

const deletedRecurringSchema = z.object({
  id: z.uuid(),
  input: recurringInputSchema,
  generatedCount: z.int().min(0),
  nextRun: z.iso.date(),
  transactionIds: z.array(z.uuid()),
});

/** Deshace deleteRecurring: misma regla, mismo calendario, mismos movimientos. */
export async function restoreRecurring(
  deleted: DeletedRecurring,
): Promise<Result> {
  await getCurrentUser();
  const parsed = deletedRecurringSchema.safeParse(deleted);
  if (!parsed.success) return { ok: false, error: "undo_failed" };
  const { id, input, generatedCount, nextRun, transactionIds } = parsed.data;

  const list = await getActiveList();
  const supabase = await createClient();
  const { error } = await supabase.rpc("restore_recurring", {
    p_row: {
      id,
      list_id: list.id,
      kind: input.kind,
      category_id: input.categoryId,
      amount: fromCents(input.amountCents),
      currency: input.currency,
      note: input.note,
      frequency: input.frequency,
      start_date: input.startDate,
      end_date: input.endDate,
      first_day: input.firstDay,
      second_day: input.secondDay,
      generated_count: generatedCount,
      next_run: nextRun,
    },
    p_ids: transactionIds,
  });
  if (error) return { ok: false, error: "undo_failed" };
  refresh();
  return { ok: true };
}

export async function linkPayment(rule: string, due: string, tx: string) {
  await getCurrentUser();
  const list = await getActiveList(),
    db = await createClient();
  const { data, error } = await db.rpc("agenda_link", {
    p_list: list.id,
    p_rule: rule,
    p_due: due,
    p_tx: tx,
  });
  if (error || !data) return false;
  refresh();
  return true;
}

export async function recordPayment(
  rule: string,
  due: string,
  paid: string,
  cents: number,
  currency: string,
) {
  await getCurrentUser();
  if (
    !z.uuid().safeParse(rule).success ||
    !z.iso.date().safeParse(due).success ||
    !z.iso.date().safeParse(paid).success ||
    !z.int().positive().max(9_999_999_999).safeParse(cents).success ||
    !currencySchema.safeParse(currency).success
  )
    return false;
  const list = await getActiveList();
  const db = await createClient();
  const { data, error } = await db.rpc("agenda_pay", {
    p_list: list.id,
    p_rule: rule,
    p_due: due,
    p_paid: paid,
    p_cents: cents,
    p_currency: currency,
  });
  if (error || !data) return false;
  // Only used to offer Undo: the payment is saved even if this read fails.
  const { data: payment } = await db
    .from("transactions")
    .select("id")
    .match({ list_id: list.id, recurring_id: rule, agenda_due: due })
    .maybeSingle();
  refresh();
  return { id: payment?.id ?? null };
}
