"use client";
import { queued, report, type FlowSignal } from "@/lib/analytics/journey";
import { saveDraft } from "@/lib/offline/submit";
import { useLocalHome } from "./offline-context";

import { loanLabels } from "@/i18n/personal";
import {
  useId,
  useImperativeHandle,
  useRef,
  useMemo,
  useState,
  useTransition,
} from "react";
import { parsePersonal, type PersonalLoan } from "@/lib/personal";
import {
  deletePersonal,
  recordPersonal,
} from "@/app/[lang]/(app)/personal-actions";
import { useOffline } from "next/offline";
import { ArrowUp, CalendarDays, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmDictation } from "@/lib/ai/dictation";
import { Suggestion } from "@/components/analytics/suggestion";
import { VoiceButton } from "@/components/voice-button";
import { createTransaction } from "@/app/[lang]/(app)/actions";
import type { Category, TransactionRow } from "@/lib/data";
import { dateLocale, dayLabel, fromISODate } from "@/lib/dates";
import { NO_CATEGORY_COLOR } from "@/lib/schemas";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import {
  notSpending,
  parseExpense,
  reviewAmount,
  type CategoryHistory,
} from "@/lib/parser";
import { savedToast, undoToast } from "./undo-toast";
import { useT, useLocale } from "@/i18n/provider";

// Si el texto no indica categoría: la de "otros" (nombre por idioma).
const FALLBACK_CATEGORIES = ["Other", "Otros"];

export function QuickAdd({
  owner,
  personal: serverPersonal,
  today: serverToday,
  payday: serverPayday,
  ref,
  pastMonth,
  categories: serverCategories,
  history,
  currency,
  month: serverMonth,
  spentThisMonth: serverSpentThisMonth,
  onOptimistic,
}: {
  owner: string;
  personal: PersonalLoan[] | null;
  today: string;
  payday?: string;
  ref: React.Ref<{ fill: (value: string) => void }>;
  pastMonth: boolean;
  categories: Category[];
  /** Categorías aprendidas de los movimientos guardados. */
  history: CategoryHistory;
  currency: CurrencyCode;
  /** Mes actual "YYYY-MM": el presupuesto solo aplica a gastos de este mes. */
  month: string;
  /** Gastado este mes por categoría, en centavos. */
  spentThisMonth: Record<string, number>;
  /** Muestra el gasto en la lista al instante, antes de que se confirme. */
  onOptimistic?: (transaction: TransactionRow) => void;
}) {
  const local = useLocalHome();
  const t = useT();
  const offline = useOffline();
  const personal = local?.view.loans ?? serverPersonal;
  const today = local?.today ?? serverToday;
  const payday = local
    ? local.view.stalePeriod
      ? undefined
      : local.view.period?.to
    : serverPayday;
  const categories = local?.view.categories ?? serverCategories;
  const month = local ? today.slice(0, 7) : serverMonth;
  const spentThisMonth = local?.view.spentThisMonth ?? serverSpentThisMonth;
  const locale = useLocale();
  const errorId = useId();
  const [error, setError] = useState("");
  const [live, setLive] = useState<string | null>(null);
  const dictation = useRef<string | null>(null);
  const [text, setText] = useState("");
  // La categoría que elige el usuario a mano gana a la que adivina el parser.
  const [pickedCategoryId, setPickedCategoryId] = useState<string | null>(null);
  // El texto vino del micrófono (aunque luego se corrija a mano).
  const [fromVoice, setFromVoice] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [saving, startTransition] = useTransition();
  const request = useRef<{ payload: string; id: string } | null>(null);
  // Un registro, desde que se abre hasta que se guarda.
  const attempt = useRef<string | null>(null);
  function step(type: FlowSignal["type"]) {
    attempt.current ??= crypto.randomUUID();
    report({ attempt: attempt.current, type });
  }
  useImperativeHandle(
    ref,
    () => ({
      fill(value) {
        if (saving) return;
        setError("");
        setText(value);
        setPickedCategoryId(null);
        setFromVoice(false);
        input.current?.focus();
      },
    }),
    [saving],
  );

  const parsed = useMemo(
    () =>
      text.trim()
        ? parseExpense(
            text,
            categories,
            local ? fromISODate(today) : new Date(),
            history,
          )
        : null,
    [text, categories, history, local, today],
  );
  const review = reviewAmount(text, categories, currency, locale);
  const loan = parsePersonal(text, today, personal ?? [], payday);
  const lt = loanLabels[locale];
  const issue = !loan
    ? ""
    : !personal
      ? t.errors.save_failed
      : loan.currency && loan.currency !== currency
        ? lt.useListCurrency
        : local?.view.stalePeriod &&
            !loan.payment &&
            (!loan.entry.due || loan.invalidDate)
          ? t.offline.stale
          : loan.invalidDate
            ? lt.checkDueDate
            : loan.invalidPayment
              ? lt.checkBalanceOrChooseALoanOnHome
              : loan.invalidName || !loan.entry.cents
                ? t.quickAdd.missingAmount
                : "";
  const fallbackId =
    categories.find((c) => FALLBACK_CATEGORIES.includes(c.name))?.id ?? null;
  const categoryId = pickedCategoryId ?? parsed?.categoryId ?? fallbackId;
  const category = categories.find((c) => c.id === categoryId);
  // "netflix 15 usd" → USD; sin moneda escrita, la de la lista.
  const entryCurrency = parsed?.currency ?? currency;

  // Cuánto quedaría del presupuesto si se guarda este gasto.
  const remainingAfter =
    parsed?.amountCents != null &&
    entryCurrency === currency &&
    !local?.view.staleMonth &&
    category?.budgetCents != null &&
    category.kind === "expense" &&
    parsed.date.startsWith(month)
      ? category.budgetCents -
        (spentThisMonth[category.id] ?? 0) -
        parsed.amountCents
      : null;

  const later = !!parsed && !loan && parsed.date > today;
  const moved = loan ? null : notSpending(text);

  function reset() {
    attempt.current = null;
    setText("");
    setPickedCategoryId(null);
    setFromVoice(false);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!parsed || saving || live !== null) return;
    if (loan) {
      if (issue) {
        setError(issue);
        return;
      }
      const payload = JSON.stringify(loan.entry);
      if (request.current?.payload !== payload)
        request.current = { payload, id: crypto.randomUUID() };
      const id = request.current.id;
      setError("");
      startTransition(async () => {
        if (
          !(await (local
            ? saveDraft(local.session, { type: "loan", input: loan.entry, id })
            : recordPersonal(loan.entry, id, currency).catch(() => false)))
        ) {
          report({ attempt: id, type: "rejected" });
          setError(t.errors.save_failed);
          return;
        }
        if (local) queued(id);
        else report({ attempt: id, type: "saved" });
        if (fromVoice && dictation.current)
          void confirmDictation(
            owner,
            dictation.current,
            text,
            loan.entry.cents,
            currency,
          ).catch(() => toast.error(t.voice.logs.failed));
        reset();
        request.current = null;
        if (local) toast.success(t.offline.saved);
        else undoToast(lt.loanActivitySaved, () => deletePersonal(id), t);
      });
      return;
    }
    if (parsed.amountCents === null) {
      setError(
        review.negative
          ? t.quickAdd.negative
          : t.quickAdd.missingAmount +
              ". " +
              t.quickAdd.missingAmountHint(currency === "COP"),
      );
      input.current?.focus();
      return;
    }
    const amountCents = parsed.amountCents;
    const entry = entryCurrency;
    const typed = { text, pickedCategoryId, fromVoice };
    const voiceId = fromVoice ? dictation.current : null;
    function reviewed() {
      if (voiceId)
        void confirmDictation(owner, voiceId, text, amountCents, entry).catch(
          () => toast.error(t.voice.logs.failed),
        );
    }
    const note =
      parsed.ruleLabel && categoryId !== parsed.categoryId
        ? parsed.note.replace(parsed.ruleLabel + " · ", "")
        : parsed.note;
    const payload = {
      amountCents,
      currency: entry,
      kind: category?.kind ?? "expense",
      date: parsed.date,
      categoryId,
      note,
      source: fromVoice ? "voice" : "text",
    } as const;
    // Si se pierde la respuesta, repetir el mismo borrador conserva su UUID.
    const signature = JSON.stringify(payload);
    if (request.current?.payload !== signature) {
      request.current = { payload: signature, id: crypto.randomUUID() };
    }
    const requestId = request.current.id;
    setError("");
    startTransition(async () => {
      if (local) {
        const { source, ...input } = payload;
        if (input.currency !== currency) {
          setError(lt.useListCurrency);
          return;
        }
        if (
          !(await saveDraft(local.session, {
            id: requestId,
            type: "tx",
            input,
            source,
          }))
        ) {
          report({ attempt: requestId, type: "rejected" });
          setError(t.errors.save_failed);
          return;
        }
        queued(requestId);
        reviewed();
        reset();
        request.current = null;
        toast.success(t.offline.saved);
        return;
      }
      onOptimistic?.({
        id: `pending-${requestId}`,
        amountCents,
        currency: entry,
        kind: category?.kind ?? "expense",
        occurredOn: parsed.date,
        note,
        categoryId,
        category: category
          ? {
              name: category.name,
              emoji: category.emoji,
              color: category.color,
              kind: category.kind,
            }
          : null,
        recurring: false,
        pending: true,
      });
      const result = await createTransaction({
        ...payload,
        requestId,
      }).catch(() => ({ ok: false, error: "save_failed" }) as const);
      report({ attempt: requestId, type: result.ok ? "saved" : "rejected" });
      if (!result.ok) {
        setError(t.errors[result.error]);
        setText(typed.text);
        setPickedCategoryId(typed.pickedCategoryId);
        setFromVoice(typed.fromVoice);
        return;
      }
      reviewed();
      reset();
      request.current = null;
      savedToast(
        t.quickAdd.saved(
          category?.emoji ?? "💸",
          formatMoney(amountCents, entry, locale),
        ) +
          (payload.date === today
            ? ""
            : " · " + dayLabel(payload.date, locale)),
        requestId,
        t,
      );
    });
  }

  return (
    <form onSubmit={submit} aria-busy={saving}>
      <fieldset
        disabled={saving}
        className="flex min-w-0 flex-col gap-2 rounded-[21px] border border-input bg-card px-2 py-[7px] shadow-[0_3px_14px_#4124810d] focus-within:ring-2 focus-within:ring-primary"
      >
        {pastMonth && !parsed && (
          <p className="px-2 text-sm text-muted-foreground">
            {t.homeDesign.date} ·{" "}
            {new Intl.DateTimeFormat(dateLocale(locale), {
              dateStyle: "medium",
            }).format(new Date())}
          </p>
        )}
        {error && (
          <p
            role="alert"
            id={errorId}
            className="px-2 text-sm font-bold text-destructive"
          >
            {error}
          </p>
        )}
        {loan && (
          <div aria-live="polite" className="px-2 pt-1 text-sm">
            <b className="text-primary">
              {loan.payment
                ? loan.entry.borrowed
                  ? lt.repayment
                  : lt.collection
                : loan.entry.borrowed
                  ? lt.borrowed
                  : lt.lent}{" "}
              · {loan.entry.person}
            </b>
            <p>
              {loan.entry.borrowed !== loan.payment ? "+" : "−"}
              {formatMoney(loan.entry.cents, currency, locale)} ·{" "}
              {loan.payment
                ? lt.today
                : loan.entry.due
                  ? fromISODate(loan.entry.due).toLocaleDateString(
                      dateLocale(locale),
                      { dateStyle: "medium" },
                    )
                  : lt.noDate}
            </p>
            {issue && !error && <p>{issue}</p>}
          </div>
        )}
        {parsed && !loan && (
          <div
            aria-live="polite"
            className="flex flex-wrap items-center gap-1.5 px-1 pt-1 text-sm"
          >
            <span
              className={`flex min-h-9 items-center rounded-full px-3 font-bold ${
                parsed.amountCents === null
                  ? "bg-muted text-muted-foreground"
                  : "bg-primary/10 text-primary"
              }`}
            >
              {parsed.amountCents === null
                ? t.quickAdd.amountUnknown
                : `${category?.kind === "income" ? "+" : ""}${formatMoney(parsed.amountCents, entryCurrency, locale)}`}
            </span>
            <span className="flex min-h-9 items-center gap-1 rounded-full bg-muted px-3">
              <CalendarDays className="size-3.5" />
              {pastMonth
                ? new Intl.DateTimeFormat(dateLocale(locale), {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }).format(fromISODate(parsed.date))
                : dayLabel(parsed.date, locale)}
            </span>
            {parsed.ruleLabel && categoryId === parsed.categoryId && (
              <span className="font-semibold text-primary">
                {parsed.ruleLabel}
              </span>
            )}
            <label className="relative max-w-full">
              <span className="sr-only">{t.quickAdd.category}</span>
              <select
                value={categoryId ?? ""}
                onChange={(e) => setPickedCategoryId(e.target.value || null)}
                // text-base: con menos de 16 px, iOS hace zoom al tocarlo.
                className="h-11 max-w-full cursor-pointer appearance-none rounded-full pr-7 pl-3 text-base font-semibold text-neutral-900"
                style={{ background: category?.color ?? NO_CATEGORY_COLOR }}
              >
                {!categoryId && (
                  <option value="">{t.common.uncategorized}</option>
                )}
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.emoji} {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-neutral-900" />
            </label>
            {remainingAfter !== null && (
              <span
                className={`flex min-h-9 items-center rounded-full px-3 text-sm font-semibold ${
                  remainingAfter < 0
                    ? "bg-destructive/10 text-destructive"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {remainingAfter < 0
                  ? t.quickAdd.overBudget(
                      formatMoney(-remainingAfter, currency, locale),
                    )
                  : t.quickAdd.willRemain(
                      category!.name,
                      formatMoney(remainingAfter, currency, locale),
                    )}
              </span>
            )}
          </div>
        )}
        {parsed && !loan && parsed.amountCents !== null && (
          <div aria-live="polite" className="px-2 text-sm">
            {review.multiple && (
              <p className="font-semibold">
                {t.quickAdd.multiple(
                  formatMoney(parsed.amountCents, entryCurrency, locale),
                )}
              </p>
            )}
            {later && (
              <p className="text-muted-foreground">
                {payday && parsed.date < payday
                  ? t.quickAdd.laterReserved(dayLabel(parsed.date, locale))
                  : t.quickAdd.later(dayLabel(parsed.date, locale))}
              </p>
            )}
            {moved && category?.kind !== "income" && (
              <p className="font-semibold">
                {moved === "cash" ? t.quickAdd.cash : t.quickAdd.savings}
              </p>
            )}
            {review.unit && (
              <button
                type="button"
                className="min-h-11 cursor-pointer font-bold text-primary hover:underline"
                onClick={() => {
                  setText(review.unit!.text);
                  input.current?.focus();
                }}
              >
                {t.quickAdd.units(
                  formatMoney(review.unit.cents, entryCurrency, locale),
                )}
              </button>
            )}
            {review.thousands && (
              <button
                type="button"
                className="min-h-11 cursor-pointer font-bold text-primary hover:underline"
                onClick={() => {
                  setText(review.thousands!);
                  input.current?.focus();
                }}
              >
                {t.quickAdd.thousands(
                  formatMoney(parsed.amountCents * 1000, currency, locale),
                )}
              </button>
            )}
          </div>
        )}
        {saving && offline && !local && (
          <p role="status" className="px-2 text-sm font-semibold">
            {t.quickAdd.waiting}
          </p>
        )}
        {live !== null && (
          <div className="min-w-0 rounded-xl bg-muted px-3 py-2">
            <p className="text-xs font-semibold text-muted-foreground">
              {t.voice.logs.local}
            </p>
            <p
              role="status"
              aria-live="polite"
              className="text-base font-medium break-words"
            >
              {live || t.voice.tiny.listening}
            </p>
          </div>
        )}
        <Suggestion onAccept={() => input.current?.focus()} />
        <div className="flex items-center gap-2">
          <Input
            ref={input}
            value={text}
            aria-describedby={error ? errorId : undefined}
            aria-invalid={!!error}
            onFocus={() => step("open")}
            onChange={(e) => {
              setError("");
              if (e.target.value && !fromVoice) step("typed");
              if (!e.target.value) {
                dictation.current = null;
                setFromVoice(false);
              }
              setText(e.target.value);
            }}
            placeholder={t.homeDesign.placeholder}
            aria-label={t.quickAdd.label}
            autoComplete="off"
            enterKeyHint="send"
            className="h-11 rounded-2xl border-0 bg-transparent text-base shadow-none outline-none! focus-visible:ring-0 md:text-base dark:bg-transparent"
          />
          <VoiceButton
            owner={owner}
            onStart={() => step("open")}
            onLive={setLive}
            draft={text}
            onText={(spoken, id) => {
              if (input.current?.matches(":disabled")) return;
              // Vista previa como siempre: se revisa y se guarda con Enter.
              setError("");
              dictation.current = id;
              setText(spoken);
              setPickedCategoryId(null);
              setFromVoice(true);
            }}
          />
          <Button
            type="submit"
            size="icon"
            data-action="save_submit"
            aria-label={t.quickAdd.save}
            disabled={!parsed || live !== null}
            className="size-11 shrink-0 rounded-2xl disabled:opacity-100 [&_svg]:size-5"
          >
            <ArrowUp />
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
