"use client";
import { VioletCard } from "@/components/page-motion";
import { useState, useTransition } from "react";
import Link from "next/link";
import {
  ChevronRight,
  ListChecks,
  CalendarDays,
  Sparkles,
  ArrowRight,
  Landmark,
  Tags,
  PiggyBank,
  CircleCheck,
} from "lucide-react";
import { guide } from "@/i18n/guide";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { formatMoney } from "@/lib/money";
import { agenda } from "@/i18n/agenda";
import type { urgent } from "@/lib/agenda";
import { type Task, type Evidence } from "@/lib/pay-tasks";
import type { currentTasks } from "@/lib/task-data";
import { checkTask } from "./actions";

import type { Advice } from "@/lib/home-assistant";
import { adviceText } from "@/i18n/assistant";
type Props = NonNullable<Awaited<ReturnType<typeof currentTasks>>> & {
  advice?: Advice;
  batch: ReturnType<typeof urgent>;
  missing: number;
  evidence: Evidence;
  initial: string[];
};
export function TaskList({
  advice,
  batch,
  missing,
  today,
  scope,
  period,
  tasks,
  evidence,
  initial,
}: Props) {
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
  const t = agenda[locale],
    money = (n: number) => formatMoney(n, scope.currency, locale);
  const tip =
    advice && !["review", "done"].includes(advice.kind)
      ? adviceText(advice, locale, today, money, date)
      : null;
  const complete = (x: Task) => automatic(x.id) || checked.includes(x.id);
  const weight = (x: Task) =>
    x.id === "obligations" && batch
      ? 0
      : x.id === "principal" && evidence.principal
        ? 1
        : x.id === "savings"
          ? 2
          : x.id === "records" && missing
            ? 3
            : x.stage === "closing" && today === period.end
              ? 4
              : 5;
  const waiting = tasks
    .filter((x) => !complete(x))
    .sort((a, b) => weight(a) - weight(b));
  const current = waiting.slice(0, 3),
    later = waiting.slice(3),
    finished = tasks.filter(complete);
  const path = (x: Task) =>
    x.id === "records" && missing
      ? "/transactions?category=none"
      : x.id === "wants"
        ? "/plan/budget"
        : x.path;
  function row(x: Task) {
    const id = x.id,
      auto = automatic(id),
      e = evidence[id],
      ok = complete(x),
      Icon = ok
        ? CircleCheck
        : id === "obligations"
          ? Landmark
          : id === "savings"
            ? PiggyBank
            : Tags;
    const title =
      id === "obligations" && batch && !ok
        ? (batch.day < today ? t.pay : t.reserve) + " " + money(batch.cents)
        : id === "records" && missing
          ? t.classify + " (" + missing + ")"
          : id === "savings" && !ok
            ? t.goal
            : g.labels[id];
    const sub = auto
      ? g.auto
      : ok
        ? g.manual
        : id === "obligations" && batch
          ? (batch.day < today ? t.late + " · " : "") +
            date(batch.day) +
            " · " +
            batch.names
          : id === "records" && missing
            ? t.unassigned
            : id === "principal" && e
              ? e.value + " / " + e.target
              : e
                ? t.missing + " " + money(e.target - e.value)
                : x.amount
                  ? money(x.amount)
                  : g.stages[x.stage];
    return (
      <div className="v4-row" key={id}>
        <label className="v4-check">
          <input
            type="checkbox"
            aria-label={g.labels[id]}
            checked={ok}
            disabled={auto || pending}
            onChange={() => toggle(id, !ok)}
          />
          <i
            key={String(ok)}
            className={ok ? "animate-tick" : undefined}
            data-tone={ok || id === "savings" ? "green" : "blue"}
          >
            <Icon />
          </i>
        </label>
        <Link
          className="v4-task"
          href={to(
            id === "obligations" && batch ? "/recurring?from=tasks" : path(x),
          )}
        >
          <span>
            {title}
            <small>{sub}</small>
          </span>
          <ChevronRight />
        </Link>
      </div>
    );
  }
  return (
    <>
      <VioletCard>
        <div className="v4-banner">
          <div>
            <label>
              <ListChecks />
              {t.progress}
            </label>
            <strong>
              {done}{" "}
              <small>
                {t.of} {total} {t.tasks}
              </small>
            </strong>
            <progress value={done} max={total} aria-label={g.tasks} />
          </div>
          <div>
            <label>
              <CalendarDays />
              {date(period.from)} – {date(period.end)}
            </label>
            <b>
              {t.close} · {today === period.end ? t.today : date(period.end)}
            </b>
            <small>
              {t.payday} · {date(period.to)}
            </small>
          </div>
        </div>
      </VioletCard>
      {failed && <p role="alert">{g.failed}</p>}
      <div className="v4-grid">
        <div>
          <h2>
            {t.now}
            <small>
              {current.length} {t.tasks}
            </small>
          </h2>
          {current.map(row)}
          {later.length > 0 && (
            <details className="v4-fold">
              <summary>
                {t.later} · {later.length}
              </summary>
              {later.map(row)}
            </details>
          )}
          {finished.length > 0 && (
            <details className="v4-fold">
              <summary>
                {t.done} · {finished.length}
              </summary>
              {finished.map(row)}
            </details>
          )}
        </div>
        <div className="v4-side">
          {tip &&
            (!current[0] ||
              tip.path.split("?")[0] !== path(current[0]).split("?")[0] ||
              advice?.kind === "shortfall") && (
              <article className="spend-advice">
                <div>
                  <span>
                    <Sparkles />
                    {t.suggest}
                  </span>
                  <h2>{tip.title}</h2>
                  <p>{tip.body}</p>
                </div>
                <Link href={to(tip.path)}>
                  {tip.cta}
                  <ArrowRight size={17} />
                </Link>
              </article>
            )}
          {!tip && batch && !current.some((x) => x.id === "obligations") && (
            <Link className="text-primary" href={to("/recurring?from=tasks")}>
              {t.open}
            </Link>
          )}
          <small>{g.reset}</small>
        </div>
      </div>
    </>
  );
}
