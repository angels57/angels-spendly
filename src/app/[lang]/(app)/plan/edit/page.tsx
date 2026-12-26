import Link from "next/link";
import { Suspense } from "react";
import { PlanEditor } from "@/components/plan-editor";
import { getDictionary, getLocalHref } from "@/i18n/server";
import { getActiveList, getPayPlan } from "@/lib/data";

export default function EditPage() {
  return (
    <Suspense>
      <EditContent />
    </Suspense>
  );
}

async function EditContent() {
  const list = await getActiveList();
  const { data, error } = await getPayPlan(list.id, list.currency);
  if (error) {
    const { pay } = await getDictionary();
    const to = await getLocalHref();
    return (
      <div data-plan-editor>
        <p role="alert">{pay.loadError}</p>
        <Link
          className="inline-flex min-h-11 items-center text-primary"
          href={to("/plan")}
        >
          {pay.cancel}
        </Link>
      </div>
    );
  }
  return <PlanEditor listId={list.id} currency={list.currency} plan={data} />;
}
