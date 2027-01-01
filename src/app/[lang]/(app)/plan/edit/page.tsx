import { PageMotion } from "@/components/page-motion";
import type { Metadata } from "next";
import { loadPreview } from "./preview";
import { amounts, planSchema } from "@/lib/pay-plan";
import Link from "next/link";
import { Suspense } from "react";
import { PlanEditor } from "@/components/plan-editor";
import { getDictionary, getLocalHref } from "@/i18n/server";
import { getActiveList, getPayPlan } from "@/lib/data";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).pay.edit };
}

export default function EditPage({
  searchParams,
}: PageProps<"/[lang]/plan/edit">) {
  return (
    <PageMotion>
      <Suspense>
        <EditContent searchParams={searchParams} />
      </Suspense>
    </PageMotion>
  );
}

async function EditContent({
  searchParams,
}: Pick<PageProps<"/[lang]/plan/edit">, "searchParams">) {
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
  const { field } = await searchParams;
  const target = amounts.find((k) => k === field && k !== "income");
  const preview =
    target && data && planSchema.safeParse(data).success
      ? await loadPreview(
          list.id,
          list.currency,
          data.first_day,
          data.second_day,
        )
      : null;
  return (
    <PlanEditor
      key={target}
      initialField={target}
      initialPreview={preview}
      listId={list.id}
      currency={list.currency}
      plan={data}
    />
  );
}
