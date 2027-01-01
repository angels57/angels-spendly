import { PageMotion } from "@/components/page-motion";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ManagerSkeleton } from "@/components/skeletons";
import { CategoryManager } from "@/components/category-manager";
import { getActiveList, getCategoriesWithCounts, getPayPlan } from "@/lib/data";
import { getDictionary } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).meta.categories };
}

export default function CategoriesPage() {
  return (
    <PageMotion>
      <Suspense fallback={<ManagerSkeleton />}>
        <Categories />
      </Suspense>
    </PageMotion>
  );
}

async function Categories() {
  const list = await getActiveList();
  const [categories, { data: plan }] = await Promise.all([
    getCategoriesWithCounts(list.id),
    getPayPlan(list.id, list.currency),
  ]);
  return (
    <CategoryManager
      categories={categories}
      currency={list.currency}
      wants={plan?.categories ?? null}
    />
  );
}
