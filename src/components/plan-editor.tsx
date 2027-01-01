"use client";
import { planNav } from "@/i18n/plan-nav";
import { useCallback, useState, useRef, useTransition, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { savePlan } from "@/app/[lang]/(app)/pay-plan";
import { loadPreview } from "@/app/[lang]/(app)/plan/edit/preview";
import { useLocale, useLocalHref, useT } from "@/i18n/provider";
import {
  amounts,
  available,
  margin,
  planSchema,
  type Plan,
} from "@/lib/pay-plan";
import { dateLocale, fromISODate } from "@/lib/dates";
import { formatAmountInput, formatMoney } from "@/lib/money";
import { parseAmount } from "@/lib/parser";
import { AmountInput } from "./amount-input";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

type Amount = (typeof amounts)[number];
type Preview = Awaited<ReturnType<typeof loadPreview>>;

export function PlanEditor({
  initialField,
  initialPreview,
  plan,
  listId,
  currency,
}: {
  initialField?: Amount;
  initialPreview: Preview;
  plan: Plan | null;
  listId: string;
  currency: string;
}) {
  const { pay: t, planDesign: d } = useT();
  const locale = useLocale(),
    to = useLocalHref();
  const n = planNav[locale];
  const [move, setMove] = useState<"go" | "back">();
  const [step, setStep] = useState(
    initialPreview ? (initialField === "wants" ? 2 : 1) : 0,
  );
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview>(initialPreview);
  const [days, setDays] = useState({
    first_day: String(plan?.first_day ?? 15),
    second_day: String(plan?.second_day ?? 31),
  });
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(
      amounts.map((k) => [
        k,
        plan
          ? formatAmountInput(plan[k], currency, locale)
          : k === "income"
            ? ""
            : "0",
      ]),
    ),
  );
  const [ids, setIds] = useState(plan?.categories ?? []);
  const title = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const requestedField = useRef(initialField);
  useEffect(() => {
    const field = requestedField.current;
    requestedField.current = undefined;
    const input =
      field &&
      form.current?.querySelector<HTMLInputElement>(`[name="${field}"]`);
    (input || title.current)?.focus();
  }, [step]);
  const numbers = Object.fromEntries(
    amounts.map((k) => [k, parseAmount(draft[k]) ?? 0]),
  ) as Pick<Plan, Amount>;
  const selected = ids.filter((id) =>
    preview?.options.some((o) => o.id === id),
  );
  const value = {
    ...numbers,
    first_day: Number(days.first_day),
    second_day: Number(days.second_day),
    categories: selected,
    currency,
    list_id: listId,
  };
  const left = margin(value);
  const [refreshing, refresh] = useTransition();
  const refreshCategories = useCallback(
    () =>
      refresh(async () => {
        try {
          const updated = await loadPreview(
            listId,
            currency,
            Number(days.first_day),
            Number(days.second_day),
          );
          if (updated) {
            setPreview(updated);
            setError("");
          } else setError(d.changed);
        } catch {
          setError(t.loadError);
        }
      }),
    [days, currency, listId, d.changed, t.loadError],
  );
  useEffect(() => {
    if (step !== 2 || preview?.options.length || pending || refreshing) return;
    window.addEventListener("focus", refreshCategories);
    return () => window.removeEventListener("focus", refreshCategories);
  }, [step, preview, pending, refreshing, refreshCategories]);
  const result =
    preview && selected.length
      ? available(value, preview.options, preview.rows, preview.month)
      : null;
  const money = (n: number) => formatMoney(n, currency, locale);
  const labels = [d.steps, d.commit, d.wants];
  const questions = [d.when, d.reserve, d.personal];
  function fail(message: string, name?: string) {
    setError(message);
    requestAnimationFrame(() => {
      (name
        ? form.current?.querySelector<HTMLInputElement>(`[name="${name}"]`)
        : alert.current
      )?.focus();
    });
  }
  // Leave the document on explicit exit so Activity cannot revive a discarded draft.
  function persist(input: typeof value | null) {
    start(async () => {
      try {
        const saved = await savePlan(listId, currency, input);
        if (saved === "changed") return fail(d.changed);
        if (saved === "categories") {
          const updated = await loadPreview(
            listId,
            currency,
            value.first_day,
            value.second_day,
          );
          if (!updated) return fail(d.changed);
          setPreview(updated);
          return fail(t.invalid);
        }
        if (saved) {
          window.location.replace(to(input ? "/plan/budget" : "/plan"));
          return;
        }
      } catch {}
      fail(t.failed);
    });
  }
  function advance() {
    setError("");
    if (step === 0) {
      if (value.first_day >= value.second_day)
        return fail(d.days, "second_day");
      if (!numbers.income) return fail(t.check, "income");
      start(async () => {
        try {
          const data = await loadPreview(
            listId,
            currency,
            value.first_day,
            value.second_day,
          );
          if (!data) return fail(d.changed);
          setPreview(data);
          setMove("go");
          setStep(1);
        } catch {
          fail(t.loadError);
        }
      });
      return;
    }
    if (step === 1) {
      if (left + numbers.wants < 0)
        return fail(
          d.negative,
          amounts.slice(1, -1).find((k) => numbers[k] > 0),
        );
      setMove("go");
      setStep(2);
      return;
    }
    if (left < 0) return fail(d.negative, "wants");
    if (!selected.length)
      return fail(d.choose, preview?.options.length ? "categories" : undefined);
    if (!planSchema.safeParse(value).success) return fail(t.check);
    persist(value);
  }
  function field(k: Amount, label: string) {
    return (
      <label key={k} className="block min-w-0 space-y-2 font-bold">
        {label}
        <span className="relative block">
          <AmountInput
            name={k}
            required
            currency={currency}
            value={draft[k]}
            onChange={(amount) => setDraft({ ...draft, [k]: amount })}
            className="h-14 rounded-2xl pr-16 text-xl font-bold md:text-xl"
          />
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">
            {currency}
          </span>
        </span>
        {numbers[k] > 0 && (
          <small className="block font-normal text-muted-foreground tabular-nums">
            {money(numbers[k])}
          </small>
        )}
      </label>
    );
  }
  return (
    <form
      data-plan-editor
      ref={form}
      className="flex flex-1 flex-col gap-4 pb-1"
      onChange={() => setError("")}
      onSubmit={(e) => {
        e.preventDefault();
        advance();
      }}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          aria-label={d.back}
          className="size-11 justify-self-start"
          disabled={pending || refreshing}
          onClick={() => {
            if (!step)
              return window.location.replace(
                to(plan ? "/plan/budget" : "/plan"),
              );
            setError("");
            setMove("back");
            setStep(step - 1);
          }}
        >
          <ArrowLeft className="size-5" />
        </Button>
        <b>{t.title}</b>
        <a
          aria-disabled={pending || refreshing}
          style={{ opacity: pending ? 0.5 : 1 }}
          href={to(plan ? "/plan/budget" : "/plan")}
          onClick={(e) => {
            e.preventDefault();
            if (!pending)
              window.location.replace(to(plan ? "/plan/budget" : "/plan"));
          }}
          className="flex min-h-11 items-center justify-self-end text-sm text-muted-foreground"
        >
          {t.cancel}
        </a>
      </div>
      <div className="space-y-2">
        <div aria-hidden className="mb-4 flex gap-1">
          {labels.map((l, i) => (
            <span
              key={l}
              className={
                "h-1.5 flex-1 overflow-hidden rounded-full bg-primary/15"
              }
            >
              <i
                className="bar-fill h-full bg-primary"
                style={{ ["--p" as string]: i <= step ? 100 : 0 }}
              />
            </span>
          ))}
        </div>
        <p className="text-sm font-bold text-primary" id="progress">
          {d.step(step + 1)} · {labels[step]}
        </p>
        <h1
          ref={title}
          tabIndex={-1}
          aria-describedby="progress"
          className="text-2xl font-extrabold tracking-tight outline-none"
        >
          {questions[step]}
        </h1>
        {step === 2 && <p className="text-muted-foreground">{d.hint}</p>}
      </div>
      <fieldset
        disabled={pending || refreshing}
        className="step-body min-w-0 space-y-4"
        data-move={move}
      >
        {step === 0 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {(["first_day", "second_day"] as const).map((k, i) => (
                <label className="min-w-0 space-y-2 font-bold" key={k}>
                  {t[k]}
                  <Input
                    type="number"
                    inputMode="numeric"
                    name={k}
                    required
                    min={1 + i}
                    max={i ? 31 : 27}
                    value={days[k]}
                    onChange={(e) => setDays({ ...days, [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{t.hint}</p>
            {field("income", t.income + " · " + t.allocations)}
          </>
        )}
        {step === 1 && (
          <>
            {field("obligations", t.obligations)}
            {field("needs", t.needs)}
            {field("savings", t.savings)}
            {field("extra", d.extra)}
            <p className="text-sm text-muted-foreground">{d.extraHint}</p>
            <div
              aria-live="polite"
              className="space-y-1 rounded-2xl bg-muted p-3 text-sm"
            >
              <div className="plan-between">
                {n.forecast}
                <b>{money(numbers.income)}</b>
              </div>
              <div className="plan-between">
                {n.allocated}
                <b>{money(numbers.income - left - numbers.wants)}</b>
              </div>
              <div className="plan-between">
                {left + numbers.wants < 0 ? n.excess : n.free}
                <b>{money(Math.abs(left + numbers.wants))}</b>
              </div>
            </div>
          </>
        )}
        {step === 2 && preview && (
          <>
            {field("wants", d.budget)}
            <fieldset className="min-w-0 space-y-2">
              <legend className="font-bold">{d.categories}</legend>
              <p className="text-sm text-muted-foreground">{d.select}</p>
              {ids.length !== selected.length && (
                <p role="status">{t.invalid}</p>
              )}
              {!preview.options.length && (
                <Link
                  className="flex min-h-11 items-center text-primary"
                  href={to("/categories")}
                  target="_blank"
                >
                  {t.empty}
                </Link>
              )}
              <button
                type="button"
                className="min-h-11 text-sm font-bold text-primary"
                onClick={refreshCategories}
              >
                {refreshing ? n.loading : n.refresh}
              </button>
              <div className="flex flex-wrap gap-2">
                {preview.options.map((o) => (
                  <label
                    key={o.id}
                    className="relative flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary"
                  >
                    <input
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                      name="categories"
                      value={o.id}
                      type="checkbox"
                      checked={selected.includes(o.id)}
                      onChange={(e) =>
                        setIds(
                          e.target.checked
                            ? [...selected, o.id]
                            : selected.filter((id) => id !== o.id),
                        )
                      }
                    />
                    <span aria-hidden>{o.emoji}</span>
                    <span className="wrap-anywhere">{o.name}</span>
                    {selected.includes(o.id) && (
                      <Check aria-hidden className="size-4" />
                    )}
                  </label>
                ))}
              </div>
            </fieldset>
            {result && (
              <div
                aria-live="polite"
                className={
                  "rounded-2xl p-4 " +
                  (result.remaining < 0
                    ? "bg-destructive/10 text-destructive"
                    : "bg-primary/10 text-primary")
                }
              >
                <p className="font-bold">
                  {result.remaining < 0
                    ? d.over
                    : d.until +
                      " " +
                      fromISODate(preview.to).toLocaleDateString(
                        dateLocale(locale),
                        { day: "numeric", month: "short" },
                      )}
                </p>
                <strong className="block text-3xl font-extrabold wrap-anywhere">
                  {result.remaining < 0 ? "+" : ""}
                  {money(Math.abs(result.remaining))}
                </strong>
                <p className="mt-1 text-sm text-foreground">
                  {d.spent(money(result.spent), money(numbers.wants))}
                </p>
                {result.cap && (
                  <p className="mt-2 text-sm">
                    {result.cap === "categories" ? d.cap : d.monthly}
                  </p>
                )}
              </div>
            )}
            <div>
              <p
                className={"font-bold " + (left < 0 ? "text-destructive" : "")}
              >
                {d.buffer} · {money(left)}
              </p>
              <p className="text-sm text-muted-foreground">{d.bufferHint}</p>
            </div>
          </>
        )}
      </fieldset>
      {error && (
        <p ref={alert} tabIndex={-1} role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="mt-6 space-y-4">
        <Button
          type="submit"
          disabled={pending || refreshing}
          className="h-14 w-full rounded-2xl text-base font-bold"
        >
          {pending ? (
            step === 0 ? (
              n.loading
            ) : (
              n.saving
            )
          ) : step === 2 ? (
            <>
              <Check />
              {t.save}
            </>
          ) : (
            d.next
          )}
        </Button>
        {plan && step === 0 && (
          <Button
            type="button"
            variant="ghost"
            className="mx-auto block w-fit text-sm text-destructive"
            disabled={pending || refreshing}
            onClick={() => {
              if (window.confirm(t.confirm)) persist(null);
            }}
          >
            {t.remove}
          </Button>
        )}
      </div>
    </form>
  );
}
