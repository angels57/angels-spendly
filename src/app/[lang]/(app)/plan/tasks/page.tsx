import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { currentTasks } from "@/lib/task-data";
import { createClient } from "@/lib/supabase/server";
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
  const db = await createClient();
  const { data, error } = await db
    .from("pay_tasks")
    .select("task")
    .match(active.scope);
  if (error)
    return (
      <>
        {heading}
        <p role="alert">{g.failed}</p>
      </>
    );
  const checked = data.map((row) => row.task);
  return (
    <>
      {heading}
      <TaskList
        key={JSON.stringify([active.scope, checked])}
        {...active}
        initial={checked}
      />
    </>
  );
}
