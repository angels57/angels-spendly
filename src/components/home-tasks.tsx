import { GO } from "@/components/page-motion";
import { nextAction, type Due } from "@/lib/next-action";
import { formatMoney } from "@/lib/money";
import { fromISODate, dateLocale } from "@/lib/dates";
import Link from "next/link";
import { Circle, CircleCheck, ListChecks, ChevronRight } from "lucide-react";
import { currentTasks, taskProgress } from "@/lib/task-data";
import { getLocale, getLocalHref } from "@/i18n/server";
import { guide } from "@/i18n/guide";
import { responsive } from "@/i18n/responsive";
export async function HomeTasks({
  dues,
  savings,
}: {
  dues: Due[];
  savings: number;
}) {
  const [active, locale, to] = await Promise.all([
    currentTasks(),
    getLocale(),
    getLocalHref(),
  ]);
  if (!active) return null;
  const progress = await taskProgress(active);
  const g = guide[locale],
    r = responsive[locale];
  const tasks = active.tasks.map(({ id }) => {
    const e = progress?.evidence[id];
    return {
      id,
      done: progress?.checked.includes(id) || (!!e && e.value >= e.target),
    };
  });
  const count = tasks.filter((t) => t.done).length;
  const action = nextAction(
    active.today,
    active.period.to,
    dues,
    tasks.filter((t) => !t.done).map((t) => t.id),
    savings,
  );
  const title =
    action.type === "due"
      ? r.upcoming +
        " · " +
        fromISODate(action.due.day).toLocaleDateString(dateLocale(locale), {
          day: "numeric",
          month: "short",
        })
      : action.type === "report"
        ? r.close
        : action.type === "done"
          ? r.finished
          : r.next;
  const label =
    action.type === "due"
      ? r.review + " " + action.due.label
      : action.type === "save"
        ? r.aside +
          " " +
          formatMoney(savings, active.scope.currency, locale) +
          " " +
          r.forGoal
        : action.type === "report"
          ? g.labels.report
          : action.type === "task"
            ? g.labels[action.id]
            : r.view;
  const url = !progress
    ? "/plan/tasks"
    : action.type === "due"
      ? "/recurring"
      : action.type === "save"
        ? "/plan/savings"
        : action.type === "report"
          ? "/plan/report"
          : "/plan/tasks";
  return (
    <>
      <Link
        transitionTypes={GO}
        href={to(url)}
        className="mobile-action home-tasks"
      >
        <span>
          <ListChecks size={20} />
        </span>
        <div>
          <small>
            {progress
              ? title + " · " + count + " " + r.of + " " + tasks.length
              : g.tasks}
          </small>
          <b>{progress ? label : g.failed}</b>
        </div>
        <ChevronRight size={17} />
      </Link>
      <Link
        transitionTypes={GO}
        href={to("/plan/tasks")}
        className="wide-tasks home-tasks"
      >
        <div className="flex items-center gap-2 font-extrabold">
          <ListChecks className="text-primary" size={17} />
          {g.tasks}
          {progress && (
            <span className="ml-auto text-xs text-primary">
              {count} {r.of} {tasks.length}
            </span>
          )}
        </div>
        {progress ? (
          <div className="task-preview">
            <progress
              aria-label={g.tasks}
              className="w-full accent-primary"
              value={count}
              max={tasks.length}
            />
            {tasks
              .filter((t) => ["income", "savings", "records"].includes(t.id))
              .map(({ id, done }) => {
                const Icon = done ? CircleCheck : Circle;
                return (
                  <div className="flex items-center gap-2" key={id}>
                    <Icon className="shrink-0 text-primary" size={16} />
                    <span
                      className={
                        done ? "text-muted-foreground line-through" : ""
                      }
                    >
                      {g.labels[id]}
                    </span>
                  </div>
                );
              })}
            <span className="flex items-center text-primary">
              {r.view}
              <ChevronRight size={15} />
            </span>
          </div>
        ) : (
          <p>{g.failed}</p>
        )}
      </Link>
    </>
  );
}
