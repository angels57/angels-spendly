import { spentByCategory } from "@/lib/budgets";
import { monthRange, monthTitle } from "@/lib/dates";
import { userNow } from "@/lib/today";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ManagerSkeleton } from "@/components/skeletons";
import { CategoryManager } from "@/components/category-manager";
import { getActiveList, getCategoriesWithCounts, getSummary } from "@/lib/data";
import { getDictionary, getLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).meta.categories };
}

export default function CategoriesPage() {
  return (
    <Suspense fallback={<ManagerSkeleton />}>
      <Categories />
    </Suspense>
  );
}

async function Categories() {
  const [list, now, locale] = await Promise.all([
    getActiveList(),
    userNow(),
    getLocale(),
  ]);
  const [categories, summary] = await Promise.all([
    getCategoriesWithCounts(list.id),
    getSummary(
      list.id,
      monthRange(new Date(now.getFullYear(), now.getMonth(), 1)),
    ),
  ]);
  const active = summary.filter((row) => row.currency === list.currency);
  return (
    <CategoryManager
      categories={categories}
      currency={list.currency}
      month={monthTitle(now, locale)}
      amounts={{
        expense: spentByCategory(
          active.filter((row) => row.kind === "expense"),
        ),
        income: spentByCategory(active.filter((row) => row.kind === "income")),
      }}
      uncategorized={active.filter((row) => !row.categoryId)}
    />
  );
}
