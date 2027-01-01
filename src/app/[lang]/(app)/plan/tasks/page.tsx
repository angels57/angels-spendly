import { BACK, PageMotion } from "@/components/page-motion";
import type { Metadata } from "next";
import { tracking } from "@/i18n/tracking";
import { dashboardData } from "@/components/cash-dashboard";
import { getActiveList } from "@/lib/data";
import { userNow } from "@/lib/today";
import { urgent } from "@/lib/agenda";
import { workspaceText } from "@/i18n/workspace";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { currentTasks, taskProgress } from "@/lib/task-data";

import { getLocale, getLocalHref } from "@/i18n/server";
import { guide } from "@/i18n/guide";
import { PlanSkeleton } from "@/components/skeletons";
import { TaskList } from "./task-list";

export async function generateMetadata(): Promise<Metadata> {
  return { title: guide[await getLocale()].tasks };
}

export default function TasksPage() {
  return (
    <PageMotion>
      <Suspense fallback={<PlanSkeleton />}>
        <Content />
      </Suspense>
    </PageMotion>
  );
}
async function Content() {
  const [locale, to, active] = await Promise.all([
    getLocale(),
    getLocalHref(),

    currentTasks(),
  ]);
  const g = guide[locale];
  const heading = (
    <>
      <Link
        className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
        transitionTypes={BACK}
        href={to("/plan")}
      >
        <ArrowLeft size={16} />
        {tracking[locale].back}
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
  const dashboard = await dashboardData(await getActiveList(), await userNow());
  const batch = urgent(dashboard?.dues.data ?? [], active.today);
  return (
    <div className="v4">
      <div className="v4-title">
        <Link
          transitionTypes={BACK}
          href={to("/plan")}
          aria-label={tracking[locale].back}
        >
          <ArrowLeft />
        </Link>
        <h1>{g.tasks}</h1>
      </div>
      <TaskList
        batch={batch}
        advice={dashboard?.advice}
        missing={progress.missing}
        key={JSON.stringify([active.scope, checked])}
        {...active}
        evidence={evidence}
        initial={checked}
      />
      {progress.unclassifiedIncome && (
        <Link href={to("/transactions?category=none")} className="v4-clear">
          {workspaceText[locale].income}
        </Link>
      )}
    </div>
  );
}
