"use client";
import { useState, useTransition, useRef } from "react";
import { z } from "zod";
import { PiggyBank, ChevronDown } from "lucide-react";
import { useT, useLocale } from "@/i18n/provider";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { updatePocket } from "@/app/[lang]/(app)/pockets";
import { currencyDecimals, formatMoney, fromCents, toCents } from "@/lib/money";
import { savingsStatus, type Pocket } from "@/lib/pockets";

const history = z.array(
  z.object({ id: z.string(), amount: z.number(), occurred_on: z.string() }),
);
type Mode = "create" | "edit" | "deposit" | "withdraw";
export function Pockets({
  listId,
  currency,
  items,
  allocation,
}: {
  listId: string;
  currency: string;
  items: Pocket[];
  allocation: { planned: number; extra: number; buffer: number } | null;
}) {
  const t = useT().pockets,
    locale = useLocale();
  const money = (n: number) => formatMoney(n, currency, locale);
  const status = savingsStatus(
    items,
    allocation?.planned ?? 0,
    allocation?.buffer ?? 0,
  );
  const [editor, setEditor] = useState<{ mode: Mode; item?: Pocket } | null>(
    null,
  );
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const token = useRef("");
  const open = (mode: Mode, item?: Pocket) => {
    token.current = crypto.randomUUID();
    setError("");
    setEditor({ mode, item });
  };
  const step = currencyDecimals(currency) === 0 ? 1 : 0.01;
  function form(mode: Mode, item?: Pocket) {
    const moving = mode === "deposit" || mode === "withdraw";
    return (
      <form
        key={mode}
        className="mt-3 space-y-3 rounded-xl bg-muted/50 p-3"
        onChange={() => {
          token.current = crypto.randomUUID();
          setError("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const cents = (key: string) => toCents(Number(data.get(key)));
          const amount = cents("amount");
          if (mode === "withdraw" && item && amount > item.balance) {
            setError(t.insufficient);
            return;
          }
          const input = moving
            ? {
                op: "move",
                id: item?.id,
                request: token.current,
                amount: mode === "withdraw" ? -amount : amount,
              }
            : {
                op: mode,
                id: item?.id ?? token.current,
                name: data.get("name"),
                target: data.get("target") ? cents("target") : null,
                opening: cents("opening"),
              };
          start(async () => {
            try {
              if (await updatePocket(listId, currency, input)) {
                setEditor(null);
                return;
              }
            } catch {}
            setError(t.failed);
          });
        }}
      >
        <fieldset disabled={busy} className="grid gap-3">
          <legend className="mb-2 font-semibold">
            {t[mode]} · {currency}
          </legend>
          {moving ? (
            <label>
              {t.amount}
              <Input
                name="amount"
                type="number"
                inputMode="decimal"
                required
                min={step}
                step={step}
              />
            </label>
          ) : (
            <>
              <label>
                {t.name}
                <Input
                  name="name"
                  required
                  maxLength={60}
                  defaultValue={item?.name}
                  placeholder={t.example}
                />
              </label>
              <label>
                {t.target}
                <Input
                  name="target"
                  type="number"
                  inputMode="decimal"
                  min={step}
                  step={step}
                  defaultValue={item?.target ? fromCents(item.target) : ""}
                />
              </label>
              {!item && (
                <label>
                  {t.opening}
                  <Input
                    name="opening"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={step}
                    defaultValue={0}
                  />
                  <span className="text-xs text-muted-foreground">
                    {t.openingHint}
                  </span>
                </label>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit">{t.save}</Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditor(null)}
            >
              {t.cancel}
            </Button>
          </div>
        </fieldset>
      </form>
    );
  }
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 text-sm shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold">
          <PiggyBank size={19} className="text-primary" />
          {t.title}
        </h2>
        <b className="tabular-nums">{money(status.balance)}</b>
      </div>
      {allocation && (
        <div className="space-y-1 rounded-xl bg-muted/60 p-3 text-xs">
          <div className="flex flex-wrap justify-between gap-1">
            <span>{t.net}</span>
            <b>
              {money(status.net)} / {money(allocation.planned)}
            </b>
          </div>
          <div className="flex flex-wrap justify-between gap-1">
            <span>{t.pending}</span>
            <b>{money(status.pending)}</b>
          </div>
          <div className="flex flex-wrap justify-between gap-1">
            <span>{t.free}</span>
            <b className={status.free < 0 ? "text-destructive" : ""}>
              {money(status.free)}
            </b>
          </div>
          {items.some((p) => p.debt) && (
            <div className="flex flex-wrap justify-between gap-1">
              <span>{t.debt}</span>
              <b>
                {money(
                  items.filter((p) => p.debt).reduce((s, p) => s + p.net, 0),
                )}{" "}
                / {money(allocation.extra)}
              </b>
            </div>
          )}
          <p className="text-muted-foreground">{t.note}</p>
        </div>
      )}
      {items.map((p) => (
        <article key={p.id} className="space-y-2 border-t pt-3">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-semibold wrap-anywhere">{p.name}</h3>
            <b>{money(p.balance)}</b>
          </div>
          {p.target !== null && (
            <>
              <progress
                className="block h-2 w-full accent-primary"
                aria-label={p.name}
                max={p.target}
                value={Math.min(p.target, p.balance)}
              />
              <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                <span>
                  {t.goal} {money(p.target)}
                </span>
                <span>
                  {p.balance >= p.target
                    ? t.done
                    : t.left + " " + money(p.target - p.balance)}
                </span>
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {(["deposit", "withdraw", "edit"] as const).map((mode) => (
              <Button
                type="button"
                key={mode}
                variant={mode === "deposit" ? "default" : "outline"}
                disabled={!!editor || (mode === "withdraw" && !p.balance)}
                onClick={() => open(mode, p)}
              >
                {t[mode]}
              </Button>
            ))}
          </div>
          {editor?.item?.id === p.id && form(editor.mode, p)}
          <details className="text-xs">
            <summary className="flex cursor-pointer items-center gap-1 py-1 text-muted-foreground">
              <ChevronDown size={14} />
              {t.history}
            </summary>
            {history.parse(p.history).map((h) => (
              <div key={h.id} className="flex justify-between py-1">
                <span>
                  {new Date(h.occurred_on + "T12:00:00").toLocaleDateString(
                    locale,
                  )}
                </span>
                <b>
                  {h.amount > 0 ? "+" : ""}
                  {money(h.amount)}
                </b>
              </div>
            ))}
            <div className="flex justify-between">
              <span>{t.opening}</span>
              <span>{money(p.opening)}</span>
            </div>
          </details>
        </article>
      ))}
      <p className="text-xs text-muted-foreground">{t.hint}</p>
      {editor?.mode === "create" ? (
        form("create")
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={!!editor}
          className="w-full"
          onClick={() => open("create")}
        >
          {t.create}
        </Button>
      )}
    </section>
  );
}
