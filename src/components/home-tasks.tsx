import Link from "next/link";
import { Circle, CircleCheck, ListChecks, ChevronRight } from "lucide-react";
import { currentTasks, taskProgress } from "@/lib/task-data";
import { getLocale, getLocalHref } from "@/i18n/server";
import { guide } from "@/i18n/guide";
import { responsive } from "@/i18n/responsive";
export async function HomeTasks() {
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
  return (
    <Link href={to("/plan/tasks")} className="home-tasks">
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
                    className={done ? "text-muted-foreground line-through" : ""}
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
  );
}
