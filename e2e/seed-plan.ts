import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
export async function seedPlan(
  page: Page,
  local: SupabaseClient,
  userId: string,
) {
  const list = await local
    .from("lists")
    .select("id")
    .eq("owner_id", userId)
    .single();
  const category = await local
    .from("categories")
    .select("id")
    .eq("list_id", list.data!.id)
    .eq("kind", "expense")
    .limit(1)
    .single();
  const { error: planError } = await local.from("pay_plans").insert({
    list_id: list.data!.id,
    currency: "COP",
    income: 160000000,
    obligations: 38000000,
    needs: 47150000,
    wants: 17500000,
    savings: 20000000,
    extra: 25000000,
    categories: [category.data!.id],
    first_day: 15,
    second_day: 31,
  });
  if (planError) throw planError;

  const today = await page.evaluate(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  const rules = await local.from("recurring_transactions").insert(
    [1043000, 480000].map((amount, i) => ({
      list_id: list.data!.id,
      created_by: userId,
      amount,
      note: i ? "Bicicleta" : "Última cuota",
      currency: "COP",
      kind: "expense",
      start_date: today,
      next_run: today,
      credit_reminder: true,
    })),
  );
  if (rules.error) throw rules.error;
  const income = await local.from("transactions").insert(
    [
      { amount: 1923000, currency: "COP", occurred_on: "2020-01-01" },
      { amount: 20, currency: "USD", occurred_on: today },
      { amount: 50000, currency: "COP", occurred_on: "2099-01-01" },
    ].map((row) => ({
      ...row,
      list_id: list.data!.id,
      created_by: userId,
      kind: "income",
    })),
  );
  if (income.error) throw income.error;
}
