"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getActiveList, getCurrentUser, getPayPlan } from "@/lib/data";
import { regroup } from "@/lib/plan-group";
import { fromCents, type CurrencyCode } from "@/lib/money";
import {
  budgetSchema,
  categoryInputSchema,
  type CategoryInput,
} from "@/lib/schemas";
import { toErrorCode, type ErrorCode } from "@/i18n/errors";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: ErrorCode };

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Un presupuesto por categoría y moneda: se crea/actualiza o se borra si es null.
// Los ingresos no llevan presupuesto.
async function saveBudget(
  supabase: Supabase,
  list: { id: string; currency: CurrencyCode },
  categoryId: string,
  { kind, budgetCents }: Pick<CategoryInput, "kind" | "budgetCents">,
) {
  // Los presupuestos se reactivan si vuelve a ser una categoría de gasto.
  if (kind === "income") return { error: null };
  if (budgetCents === null) {
    return supabase
      .from("budgets")
      .delete()
      .eq("list_id", list.id)
      .eq("category_id", categoryId)
      .eq("currency", list.currency);
  }
  return supabase.from("budgets").upsert(
    {
      list_id: list.id,
      currency: list.currency,
      category_id: categoryId,
      amount: fromCents(budgetCents),
    },
    { onConflict: "list_id,category_id,currency" },
  );
}

// El presupuesto vive en su propia tabla.
function categoryColumns({
  name,
  emoji,
  color,
  kind,
  keywords,
  group,
}: CategoryInput) {
  return {
    name,
    emoji,
    color,
    kind,
    keywords,
    ...(group && kind === "expense"
      ? { report_group: regroup("", group, []).reportGroup }
      : {}),
  };
}

/** "Gustos" se guarda en el plan de la quincena. Va antes que la categoría:
 * un plan sin ninguna dejaría de ser válido. */
async function saveWants(
  supabase: Supabase,
  list: { id: string; currency: CurrencyCode },
  id: string,
  { kind, group }: CategoryInput,
): Promise<ErrorCode | null> {
  if (!group || kind === "income") return null;
  const { data: plan, error } = await getPayPlan(list.id, list.currency);
  if (error) return "category_save_failed";
  if (!plan) return null;
  const { wants } = regroup(id, group, plan.categories);
  if (wants.length === plan.categories.length) return null;
  if (!wants.length) return "plan_needs_wants";
  const saved = await supabase
    .from("pay_plans")
    .update({ categories: wants })
    .eq("list_id", list.id)
    .eq("currency", list.currency);
  return saved.error ? "category_save_failed" : null;
}

function invalid(error: z.ZodError): Result {
  return {
    ok: false,
    error: toErrorCode(error.issues[0]?.message),
  };
}

export async function createCategory(
  input: CategoryInput,
  currency: CurrencyCode,
): Promise<Result> {
  await getCurrentUser();
  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const list = await getActiveList();
  if (list.currency !== currency)
    return { ok: false, error: "currency_changed" };
  const supabase = await createClient();
  // Al final del orden actual.
  const { count } = await supabase
    .from("categories")
    .select("id", { count: "exact", head: true })
    .eq("list_id", list.id);

  const { data, error } = await supabase
    .from("categories")
    .insert({
      ...categoryColumns(parsed.data),
      list_id: list.id,
      sort_order: count ?? 0,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: "category_create_failed" };

  const budget = await saveBudget(supabase, list, data.id, parsed.data);
  const wants = await saveWants(supabase, list, data.id, parsed.data);
  if (budget.error || wants) {
    return { ok: false, error: "category_created_without_budget" };
  }

  refresh();
  return { ok: true };
}

export async function updateCategory(
  id: string,
  input: CategoryInput,
  currency: CurrencyCode,
): Promise<Result> {
  await getCurrentUser();
  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!z.uuid().safeParse(id).success) {
    return { ok: false, error: "invalid_category" };
  }

  const list = await getActiveList();
  if (list.currency !== currency)
    return { ok: false, error: "currency_changed" };
  const supabase = await createClient();
  const wants = await saveWants(supabase, list, id, parsed.data);
  if (wants) return { ok: false, error: wants };
  const { data, error } = await supabase
    .from("categories")
    .update(categoryColumns(parsed.data))
    .eq("id", id)
    .eq("list_id", list.id)
    .select("id");
  if (error || data.length === 0) {
    return { ok: false, error: "category_save_failed" };
  }

  const budget = await saveBudget(supabase, list, id, parsed.data);
  if (budget.error) {
    return { ok: false, error: "budget_save_failed" };
  }

  refresh();
  return { ok: true };
}

/** Cambia solo el límite mensual de una categoría de gasto. */
export async function saveLimit(
  id: string,
  budgetCents: number | null,
  currency: CurrencyCode,
): Promise<Result> {
  await getCurrentUser();
  const parsed = budgetSchema.safeParse(budgetCents);
  if (!parsed.success || !z.uuid().safeParse(id).success)
    return { ok: false, error: "budget_save_failed" };
  const list = await getActiveList();
  if (list.currency !== currency)
    return { ok: false, error: "currency_changed" };
  const supabase = await createClient();
  const { data } = await supabase
    .from("categories")
    .select("kind")
    .eq("id", id)
    .eq("list_id", list.id)
    .maybeSingle();
  if (data?.kind !== "expense") return { ok: false, error: "invalid_category" };
  const { error } = await saveBudget(supabase, list, id, {
    kind: data.kind,
    budgetCents: parsed.data,
  });
  if (error) return { ok: false, error: "budget_save_failed" };
  refresh();
  return { ok: true };
}

export async function deleteCategory(
  id: string,
): Promise<{ ok: true; token: string } | { ok: false; error: ErrorCode }> {
  await getCurrentUser();
  if (!z.uuid().safeParse(id).success) {
    return { ok: false, error: "invalid_category" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_category_with_undo", {
    p_category_id: id,
  });
  if (error || !data) return { ok: false, error: "category_delete_failed" };

  refresh();
  return { ok: true, token: data };
}

export async function restoreCategory(token: string): Promise<Result> {
  await getCurrentUser();
  if (!z.uuid().safeParse(token).success) {
    return { ok: false, error: "undo_failed" };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("restore_category", { p_token: token });
  if (error) return { ok: false, error: "undo_failed" };

  refresh();
  return { ok: true };
}
