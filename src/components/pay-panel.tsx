import { getSummary, type SummaryRow, type Category } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { available, payPeriod, planSchema } from "@/lib/pay-plan";
import { getDictionary, getLocale } from "@/i18n/server";
import { fromISODate, dateLocale } from "@/lib/dates";
import { toCents, formatMoney } from "@/lib/money";
import { Pockets } from "./pockets";
import { margin } from "@/lib/pay-plan";
import { toISODate } from "@/lib/parser";
import { PlanEditor } from "./plan-editor";

export async function PayPanel({
  listId,
  currency,
  now,
  categories,
  month,
}: {
  listId: string;
  currency: string;
  now: Date;
  categories: Category[];
  month: SummaryRow[];
}) {
  const db = await createClient();
  const { data: plan, error } = await db
    .from("pay_plans")
    .select("*")
    .eq("list_id", listId)
    .eq("currency", currency)
    .maybeSingle();
  const { pay: t, pockets } = await getDictionary();
  const locale = await getLocale();
  if (error)
    return error.code === "PGRST205" ? null : <p role="alert">{t.loadError}</p>;
  const options = categories
    .filter((c) => c.kind === "expense")
    .map(({ id, name, emoji }) => ({ id, name, emoji }));
  const valid =
    plan &&
    planSchema.safeParse(plan).success &&
    plan.categories.every((id) => options.some((c) => c.id === id));
  const period = valid ? payPeriod(now, plan) : null;
  const today = toISODate(now);
  const [debtPockets, credits, summary] = await Promise.all([
    db
      .from("pockets")
      .select("id")
      .eq("list_id", listId)
      .eq("currency", currency)
      .eq("for_debt", true),
    db
      .from("credit_plans")
      .select("name,principal,installment")
      .eq("list_id", listId)
      .eq("currency", currency)
      .order("name"),
    db.rpc("pocket_summary", {
      p_list: listId,
      p_currency: currency,
      p_from: period?.from ?? today,
      p_to: period?.to ?? today,
    }),
  ]);
  const result =
    period && plan
      ? available(plan, categories, await getSummary(listId, period), month)
      : null;
  const date = (iso: string) =>
    fromISODate(iso).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
    });
  const money = (n: number) => formatMoney(n, currency, locale);
  return (
    <>
      <section className="space-y-3 rounded-2xl border bg-card p-4 text-sm shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h2 className="font-bold">{t.title}</h2>
          {period && (
            <span className="text-muted-foreground">
              {date(period.from)} – {date(period.end)}
            </span>
          )}
        </div>
        {result && plan && period ? (
          <>
            <div>
              <div className="text-muted-foreground">{t.left}</div>
              <strong
                className={
                  result.remaining < 0
                    ? "text-2xl text-destructive"
                    : "text-2xl text-primary"
                }
              >
                {money(result.remaining)}
              </strong>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={
                    result.spent > plan.wants
                      ? "h-full bg-destructive"
                      : "h-full bg-primary"
                  }
                  style={{
                    width:
                      Math.min(
                        100,
                        (100 * result.spent) / Math.max(plan.wants, 1),
                      ) + "%",
                  }}
                />
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-1 text-xs">
                <span>
                  {t.spent} {money(result.spent)} / {money(plan.wants)}
                </span>
                <span>
                  {t.next} {date(period.to)}
                </span>
              </div>
            </div>
            {result.remaining < plan.wants - result.spent && <p>{t.capped}</p>}
            <div className="flex justify-between gap-2 border-t pt-2">
              <span>{t.buffer}</span>
              <b>{money(result.buffer)}</b>
            </div>
            <details>
              <summary className="cursor-pointer text-muted-foreground">
                {t.details}
              </summary>
              <p className="my-2">{t.explanation}</p>
              {result.caps.map((c) => (
                <div key={c.id} className="flex justify-between gap-2">
                  <span>{options.find((o) => o.id === c.id)?.name}</span>
                  <span>{c.left === null ? t.noCap : money(c.left)}</span>
                </div>
              ))}
            </details>
          </>
        ) : (
          <p className="text-muted-foreground">{plan ? t.invalid : t.intro}</p>
        )}
        {credits.data?.length ? (
          <details className="border-t pt-2">
            <summary className="cursor-pointer font-semibold">
              {t.credits} ·{" "}
              {money(
                credits.data.reduce((s, c) => s + toCents(c.principal), 0),
              )}
            </summary>
            {credits.data.map((c) => (
              <div
                key={c.name}
                className="my-2 flex flex-wrap justify-between gap-2"
              >
                <span>
                  {c.name} · {money(toCents(c.principal))}
                </span>
                <span>
                  {money(toCents(c.installment))} {t.monthly}
                </span>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">{t.reference}</p>
          </details>
        ) : null}
        <PlanEditor
          key={JSON.stringify(plan)}
          listId={listId}
          currency={currency}
          plan={valid ? plan : null}
          options={options}
        />
      </section>
      {summary.error || debtPockets.error ? (
        <p role="alert">{pockets.loadError}</p>
      ) : (
        <Pockets
          key={listId + currency}
          listId={listId}
          currency={currency}
          items={summary.data.map((p) => ({
            ...p,
            debt: debtPockets.data.some((d) => d.id === p.id),
          }))}
          allocation={
            valid
              ? {
                  planned: plan.savings,
                  extra: plan.extra,
                  buffer: margin(plan),
                }
              : null
          }
        />
      )}
    </>
  );
}
