import "server-only";
import { accentPattern } from "./search";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { asCurrencyCode, toCents, type CurrencyCode } from "@/lib/money";
import { localizePath } from "@/i18n/config";
import { getRequestLocale } from "@/i18n/request";
import { learnCategories, type CategoryHistory } from "@/lib/parser";
import type { Frequency } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

// Capa de acceso a datos: toda lectura pasa por aquí y verifica la sesión.
// RLS es la segunda barrera: aunque algo se escape, Postgres filtra.

export type Category = Pick<
  Tables<"categories">,
  "id" | "name" | "emoji" | "color" | "kind" | "keywords"
> & {
  /** Presupuesto mensual en centavos, o null si no tiene. */
  budgetCents: number | null;
};

const CATEGORY_COLUMNS =
  "id, name, emoji, color, kind, keywords, lists(currency), budgets!budgets_category_same_list_fkey(amount, currency)";

function withBudget<
  T extends {
    lists: { currency: string };
    budgets: { amount: number; currency: string }[];
  },
>({ lists, budgets, ...category }: T) {
  const active = budgets.find((budget) => budget.currency === lists.currency);
  return {
    ...category,
    budgetCents: active ? toCents(active.amount) : null,
  };
}

export type TransactionRow = {
  id: string;
  amountCents: number;
  kind: "expense" | "income";
  currency: CurrencyCode;
  occurredOn: string;
  note: string;
  categoryId: string | null;
  category: Pick<Category, "name" | "emoji" | "color" | "kind"> | null;
  /** Generado por un movimiento recurrente. */
  recurring: boolean;
  /** Recién escrito en el quick add, aún sin confirmar (optimista). */
  pending?: boolean;
};

export type RecurringRow = {
  id: string;
  amountCents: number;
  kind: "expense" | "income";
  currency: CurrencyCode;
  note: string;
  categoryId: string | null;
  category: Pick<Category, "name" | "emoji" | "color" | "kind"> | null;
  frequency: Frequency;
  startDate: string;
  endDate: string | null;
  /** Días del mes de la quincena (solo semimonthly). */
  firstDay: number | null;
  secondDay: number | null;
  /** Próxima fecha, o null si ya terminó. */
  nextRun: string | null;
};

export type CategoryWithCount = Category & {
  transactionCount: number;
  /** Plan group stored in the category; "wants" lives in the plan. */
  reportGroup: string | null;
};

export type TransactionFilters = {
  /** Desde esta fecha (YYYY-MM-DD), inclusive. */
  from?: string;
  /** Hasta esta fecha (YYYY-MM-DD), exclusive. */
  to?: string;
  /** Texto a buscar en la nota. */
  q?: string;
  /** Id de categoría, o "none" para los movimientos sin categoría. */
  categoryId?: string;
  limit?: number;
};

export const getCurrentUser = cache(async () => {
  // getClaims() comprueba la caducidad del JWT con la hora actual: sin
  // esto, Next lo detecta como Date.now() durante el prerender.
  await connection();
  const supabase = await createClient();
  const verifiedAt = Date.now();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    redirect(localizePath(await getRequestLocale(), "/login"));
  }
  return {
    id: data.claims.sub,
    email: data.claims.email as string,
    verifiedAt,
  };
});

// Por ahora cada usuario usa su primera lista ("Personal"). El selector
// de listas llega con las listas compartidas (Fase 4).
export const getActiveList = cache(async () => {
  await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lists")
    .select("id, name, emoji, currency")
    .order("created_at")
    .limit(1)
    .single();
  if (error) throw error;
  return { ...data, currency: asCurrencyCode(data.currency) };
});

export async function getCategories(listId: string): Promise<Category[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("list_id", listId)
    .order("sort_order");
  if (error) throw error;
  return data.map(withBudget);
}

export async function getCategoriesWithCounts(
  listId: string,
): Promise<CategoryWithCount[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select(`${CATEGORY_COLUMNS}, report_group, transactions(count)`)
    .eq("list_id", listId)
    .order("sort_order");
  if (error) throw error;
  return data.map(({ transactions, report_group, ...category }) => ({
    ...withBudget(category),
    transactionCount: transactions[0]?.count ?? 0,
    reportGroup: report_group,
  }));
}

export async function getTransactions(
  listId: string,
  { from, to, q, categoryId, limit }: TransactionFilters = {},
  offset = 0,
): Promise<TransactionRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("transactions")
    .select(
      "id, amount, kind, currency, occurred_on, note, category_id, recurring_id, category:categories!transactions_category_same_list_fkey(name, emoji, color, kind)",
    )
    .eq("list_id", listId)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (from) query = query.gte("occurred_on", from);
  if (to) query = query.lt("occurred_on", to);
  if (q) query = query.filter("note", "imatch", accentPattern(q));
  if (categoryId === "none") query = query.is("category_id", null);
  else if (categoryId) query = query.eq("category_id", categoryId);
  if (limit) query = query.range(offset, offset + limit - 1);

  const { data, error } = await query;
  if (error) throw error;
  return data.map((t) => ({
    id: t.id,
    amountCents: toCents(t.amount),
    kind: t.kind,
    currency: asCurrencyCode(t.currency),
    occurredOn: t.occurred_on,
    note: t.note,
    categoryId: t.category_id,
    category: t.category,
    recurring: t.recurring_id !== null,
  }));
}

const PAGE_SIZE = 50;

export async function getTransactionPage(
  listId: string,
  filters: TransactionFilters,
  page: number,
) {
  const rows = await getTransactions(
    listId,
    { ...filters, limit: PAGE_SIZE + 1 },
    (page - 1) * PAGE_SIZE,
  );
  return {
    transactions: rows.slice(0, PAGE_SIZE),
    hasNext: rows.length > PAGE_SIZE,
  };
}

export type SummaryRow = Pick<
  TransactionRow,
  "amountCents" | "currency" | "categoryId" | "kind"
> & { count: number };

// El límite de PostgREST también se aplica a los grupos del resumen.
const SUMMARY_PAGE_SIZE = 500;

export async function getSummary(
  listId: string,
  { from, to, q, categoryId }: TransactionFilters,
): Promise<SummaryRow[]> {
  const supabase = await createClient();
  const rows: SummaryRow[] = [];
  for (;;) {
    const { data, error } = await supabase
      .rpc("transaction_summary", {
        p_list: listId,
        p_from: from,
        p_to: to,
        p_q: q || undefined,
        p_category: categoryId || undefined,
      })
      .order("currency")
      .order("kind")
      .order("category_id", { nullsFirst: false })
      .range(rows.length, rows.length + SUMMARY_PAGE_SIZE - 1);
    if (error) throw error;
    for (const group of data) {
      rows.push({
        amountCents: group.total_cents,
        currency: asCurrencyCode(group.currency),
        categoryId: group.category_id,
        kind: group.kind,
        count: group.transaction_count,
      });
    }
    if (data.length < SUMMARY_PAGE_SIZE) return rows;
  }
}

const HISTORY_LIMIT = 500;

/**
 * Lo que el quick add aprende del historial: los últimos movimientos con
 * nota y categoría, del más reciente al más antiguo.
 */
export async function getCategoryHistory(
  listId: string,
): Promise<CategoryHistory> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("note, category_id")
    .eq("list_id", listId)
    .not("category_id", "is", null)
    .neq("note", "")
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) throw error;
  return learnCategories(
    data.map((t) => ({ note: t.note, categoryId: t.category_id! })),
  );
}

export async function getRecurring(listId: string): Promise<RecurringRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_transactions")
    .select(
      "id, amount, kind, currency, note, category_id, frequency, start_date, end_date, first_day, second_day, next_run, category:categories!recurring_transactions_list_id_category_id_fkey(name, emoji, color, kind)",
    )
    .eq("list_id", listId)
    .order("next_run");
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    amountCents: toCents(r.amount),
    kind: r.kind,
    currency: asCurrencyCode(r.currency),
    note: r.note,
    categoryId: r.category_id,
    category: r.category,
    frequency: r.frequency,
    startDate: r.start_date,
    endDate: r.end_date,
    firstDay: r.first_day,
    secondDay: r.second_day,
    nextRun: r.end_date && r.next_run > r.end_date ? null : r.next_run,
  }));
}

export type NotificationPrefs = {
  notifyPayPeriod: boolean;
  notifySavings: boolean;
  notifyCredit: boolean;
  notifyBudget: boolean;
  notifyRecurring: boolean;
  notifyMonthClose: boolean;
  notifyHideAmounts: boolean;
  /** "HH:MM" en hora local, o null si el recordatorio está apagado. */
  dailyReminderAt: string | null;
};

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "notify_pay_period, notify_savings, notify_credit, notify_budget, notify_recurring, notify_month_close, notify_hide_amounts, daily_reminder_at",
    )
    .eq("id", user.id)
    .single();
  if (error) throw error;
  return {
    notifyPayPeriod: data.notify_pay_period,
    notifySavings: data.notify_savings,
    notifyCredit: data.notify_credit,
    notifyBudget: data.notify_budget,
    notifyRecurring: data.notify_recurring,
    notifyMonthClose: data.notify_month_close,
    notifyHideAmounts: data.notify_hide_amounts,
    // Postgres devuelve "21:00:00".
    dailyReminderAt: data.daily_reminder_at?.slice(0, 5) ?? null,
  };
}

export async function getPayPlan(listId: string, currency: string) {
  const db = await createClient();
  return db
    .from("pay_plans")
    .select("*")
    .eq("list_id", listId)
    .eq("currency", currency)
    .maybeSingle();
}
