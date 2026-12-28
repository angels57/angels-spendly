import { workspaceText } from "@/i18n/workspace";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { currentTasks, taskProgress } from "@/lib/task-data";

import { getLocale, getLocalHref, getDictionary } from "@/i18n/server";
import { guide } from "@/i18n/guide";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskList } from "./task-list";

export default function TasksPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
      <Content />
    </Suspense>
  );
}
async function Content() {
  const [locale, to, t, active] = await Promise.all([
    getLocale(),
    getLocalHref(),
    getDictionary(),
    currentTasks(),
  ]);
  const g = guide[locale];
  const heading = (
    <>
      <Link
        className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
        href={to("/plan")}
      >
        <ArrowLeft size={16} />
        {t.nav.plan}
      </Link>
      <h1 className="text-2xl font-extrabold">{g.tasks}</h1>
    </>
  );
  if (!active)
    return (
      <>
        {heading}
        <Link href={to("/plan/edit")} className="font-semibold text-primary">
          {g.setup}
        </Link>
      </>
    );
  const progress = await taskProgress(active);
  if (!progress)
    return (
      <>
        {heading}
        <p role="alert">{g.failed}</p>
      </>
    );
  const { checked, evidence } = progress;
  return (
    <>
      {heading}
      {progress.unclassifiedIncome && (
        <Link
          className="block rounded-xl border p-3 text-sm font-bold text-primary"
          href={to("/transactions?category=none")}
        >
          {workspaceText[locale].income}
        </Link>
      )}
      <TaskList
        key={JSON.stringify([active.scope, checked])}
        {...active}
        evidence={evidence}
        initial={checked}
      />
    </>
  );
}
