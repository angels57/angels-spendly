"use client";
import { useState, useTransition, useRef } from "react";
import { z } from "zod";
import { planNav } from "@/i18n/plan-nav";
import { Pencil, Wallet, ShieldCheck, Plus, ChevronDown } from "lucide-react";
import { useT, useLocale } from "@/i18n/provider";
import { Button } from "./ui/button";
import { Drawer, DrawerContent, DrawerTitle, DrawerHeader } from "./ui/drawer";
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
  const { pockets: t, planView: v } = useT(),
    locale = useLocale();
  const n = planNav[locale];
  const money = (n: number) => formatMoney(n, currency, locale);
  const [choice, select] = useState("");
  const selected = items.find((p) => p.id === choice)?.id ?? items[0]?.id;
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
        className="space-y-3 overflow-y-auto px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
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
          <legend className="sr-only">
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
                  <span className="text-sm text-muted-foreground">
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
            <Button className="flex-1" type="submit">
              {t.save}
            </Button>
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
    <section className="account-layout space-y-3 text-sm">
      <div className="account-index space-y-3">
        <div className="plan-purple">
          <div className="plan-line">
            <Wallet size={18} />
            {n.stock}
          </div>
          <strong>{money(status.balance)}</strong>
          {allocation && (
            <div className="plan-dates">
              {t.net}
              <b>{money(status.net)}</b>
            </div>
          )}
        </div>
        {allocation && (
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-1">
              <h2>{n.goal}</h2>
              <b className="text-primary">
                {allocation.planned
                  ? Math.round((100 * status.net) / allocation.planned) + " %"
                  : n.na}
              </b>
            </div>
            <div className="flex flex-wrap justify-between gap-1">
              <span>{n.pending}</span>
              <b>{money(status.pending)}</b>
            </div>
            {allocation.planned > 0 && (
              <div aria-hidden className="h-2 rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{
                    width:
                      Math.min(
                        100,
                        Math.max(0, (status.net / allocation.planned) * 100),
                      ) + "%",
                  }}
                />
              </div>
            )}
            <small className="block">
              {money(status.net)} {n.of} {money(allocation.planned)}
            </small>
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
            <details>
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-primary">
                {v.calculation}
              </summary>
              <div className="flex flex-wrap justify-between gap-1">
                <span>{t.free}</span>
                <b className={status.free < 0 ? "text-destructive" : ""}>
                  {money(status.free)}
                </b>
              </div>
              <p className="mt-1 text-muted-foreground">{t.note}</p>
            </details>
          </div>
        )}
        <div className="plan-between">
          <h2>{n.pockets}</h2>
          <button
            className="plan-line min-h-11 font-bold text-primary"
            aria-label={t.create}
            disabled={!!editor}
            onClick={() => open("create")}
          >
            <Plus size={17} />
            {n.create}
          </button>
        </div>
        <div className="account-picker">
          {items.map((p) => (
            <button
              key={p.id}
              aria-pressed={p.id === selected}
              onClick={() => select(p.id)}
            >
              {p.name}
              <b>{money(p.balance)}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="account-detail space-y-3">
        {items.map((p) => (
          <article
            data-selected={selected === p.id}
            key={p.id}
            className="plan-box space-y-2"
          >
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-bold wrap-anywhere">
                <ShieldCheck className="mr-2 inline text-primary" size={20} />
                {p.name}
              </h3>
              <button
                className="grid size-11 place-items-center text-primary"
                aria-label={t.edit}
                disabled={!!editor}
                onClick={() => open("edit", p)}
              >
                <Pencil size={17} />
              </button>
            </div>
            <div className="plan-between">
              <b>
                {money(p.balance)}
                {p.target ? " " + n.of + " " + money(p.target) : ""}
              </b>
              {!!p.target && (
                <b>{Math.round((100 * p.balance) / p.target)} %</b>
              )}
            </div>
            {p.target !== null && (
              <>
                <progress
                  className="block h-2 w-full accent-primary"
                  aria-label={p.name}
                  max={p.target}
                  value={Math.min(p.target, p.balance)}
                />
                <div className="flex flex-wrap justify-between gap-1 text-sm text-muted-foreground">
                  <span>
                    {p.balance >= p.target
                      ? t.done
                      : n.left + " " + money(p.target - p.balance)}
                  </span>
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              {(["deposit", "withdraw"] as const).map((mode) => (
                <Button
                  type="button"
                  key={mode}
                  className="min-h-11 flex-1"
                  variant={mode === "deposit" ? "default" : "outline"}
                  disabled={!!editor || (mode === "withdraw" && !p.balance)}
                  onClick={() => open(mode, p)}
                >
                  {t[mode]}
                </Button>
              ))}
            </div>

            <details className="text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center gap-1 py-1 text-muted-foreground">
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
        <p className="text-sm text-muted-foreground">{v.virtual}</p>
      </div>

      <Drawer
        open={!!editor}
        onOpenChange={(next) => {
          if (!next && !busy) setEditor(null);
        }}
      >
        <DrawerContent className="mx-auto max-w-md">
          {editor && (
            <>
              <DrawerHeader>
                <DrawerTitle className="text-lg font-extrabold wrap-anywhere">
                  {t[editor.mode]} · {editor.item?.name ?? currency}
                </DrawerTitle>
                {editor.mode === "create" && (
                  <p className="mt-2 text-sm text-muted-foreground">{t.hint}</p>
                )}
                {editor.item && (
                  <p className="text-primary">{money(editor.item.balance)}</p>
                )}
              </DrawerHeader>
              {form(editor.mode, editor.item)}
            </>
          )}
        </DrawerContent>
      </Drawer>
    </section>
  );
}
