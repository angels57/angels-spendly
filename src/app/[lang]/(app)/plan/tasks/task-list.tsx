"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { guide } from "@/i18n/guide";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { formatMoney } from "@/lib/money";
import { stages, type Evidence } from "@/lib/pay-tasks";
import type { currentTasks } from "@/lib/task-data";
import { checkTask } from "./actions";

type Props = NonNullable<Awaited<ReturnType<typeof currentTasks>>> & {
  evidence: Evidence;
  initial: string[];
};
export function TaskList({ scope, period, tasks, evidence, initial }: Props) {
  const locale = useLocale(),
    to = useLocalHref(),
    g = guide[locale];
  const [checked, setChecked] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const automatic = (id: keyof Evidence) => {
    const e = evidence[id];
    return !!e && e.value >= e.target;
  };
  const total = tasks.length,
    done = tasks.filter(
      (t) => automatic(t.id) || checked.includes(t.id),
    ).length;
  const date = (iso: string) =>
    new Date(iso + "T12:00:00").toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  function toggle(task: string, value: boolean) {
    const previous = checked;
    setChecked(
      value ? [...checked, task] : checked.filter((id) => id !== task),
    );
    setFailed(false);
    start(async () => {
      try {
        if (await checkTask({ ...scope, task, checked: value })) return;
      } catch {}
      setChecked(previous);
      setFailed(true);
    });
  }
  return (
    <>
      <section className="space-y-2 rounded-2xl bg-primary/10 p-4">
        <div className="flex flex-wrap items-center justify-between gap-1 text-sm font-semibold">
          <span>
            {date(period.from)} – {date(period.end)}
          </span>
          <strong aria-live="polite" className="text-lg text-primary">
            {done} / {total}
          </strong>
        </div>
        <progress
          aria-label={g.tasks}
          className="block h-2 w-full accent-primary"
          value={done}
          max={total}
        />
        <p className="text-sm">{done === total ? g.done : g.reset}</p>
      </section>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {g.failed}
        </p>
      )}
      {stages.map((stage) => {
        const rows = tasks.filter((t) => t.stage === stage);
        return (
          <section key={stage} className="space-y-2">
            <h2 className="font-bold">{g.stages[stage]}</h2>
            {stage === "review" && (
              <p className="text-sm text-muted-foreground">{g.routine}</p>
            )}
            <div className="divide-y rounded-2xl border bg-card px-3">
              {rows.map(({ id, amount, path }) => {
                const e = evidence[id],
                  auto = automatic(id),
                  manual = checked.includes(id);
                const complete = auto || manual;
                const display = (n: number) =>
                  id === "principal"
                    ? String(n)
                    : formatMoney(n, scope.currency, locale);
                return (
                  <div key={id} className="flex items-center gap-1">
                    <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-3">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-primary"
                        checked={complete}
                        disabled={pending || auto}
                        onChange={(e) => toggle(id, e.target.checked)}
                      />
                      <span className="min-w-0 text-sm">
                        <span
                          className={
                            complete
                              ? "text-muted-foreground line-through"
                              : "font-semibold"
                          }
                        >
                          {g.labels[id]}
                        </span>
                        {e ? (
                          <span className="mt-1 block text-xs text-muted-foreground">
                            <b className="block text-sm text-primary tabular-nums">
                              {display(e.value)} / {display(e.target)}
                            </b>
                            {auto ? g.auto : manual ? g.manual : g.progress}
                          </span>
                        ) : (
                          amount !== null && (
                            <b className="mt-0.5 block text-primary tabular-nums">
                              {formatMoney(amount, scope.currency, locale)}
                            </b>
                          )
                        )}
                      </span>
                    </label>
                    <Link
                      aria-label={g.open + " · " + g.labels[id]}
                      href={to(path)}
                      className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                    >
                      {complete ? (
                        <CheckCircle2 className="size-5 text-primary" />
                      ) : (
                        <ArrowUpRight className="size-5" />
                      )}
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}
