"use client";
import { GO, BACK } from "@/components/page-motion";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { selectClassName } from "@/components/transaction-form";
import type { Category } from "@/lib/data";
import { localizePath } from "@/i18n/config";
import { useLocale, useLocalHref, useT } from "@/i18n/provider";

import { filtersHref, type Filters } from "@/lib/filters-href";

const SEARCH_DEBOUNCE_MS = 300;

export function TransactionFilters({
  filters,
  monthTitle,
  prevMonth,
  nextMonth,
  categories,
}: {
  filters: Filters;
  monthTitle: string;
  prevMonth: string;
  nextMonth: string | null;
  categories: Category[];
}) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const localHref = useLocalHref();
  const [q, setQ] = useState(filters.q);
  const { month, category, all, view } = filters;
  const [lastQuery, setLastQuery] = useState(filters.q);
  if (lastQuery !== filters.q) {
    setLastQuery(filters.q);
    if (!filters.q) setQ("");
  }

  // La búsqueda actualiza la URL al dejar de escribir.
  useEffect(() => {
    if (q.trim() === filters.q) return;
    const timer = setTimeout(() => {
      router.replace(
        localizePath(
          locale,
          filtersHref({ month, category, all, q: q.trim() }),
        ),
        {
          scroll: false,
        },
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [q, filters.q, month, category, all, router, locale]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Link
          href={localHref(
            filtersHref({ ...filters, all: false, month: prevMonth }),
          )}
          transitionTypes={BACK}
          aria-label={t.filters.previousMonth}
          className="rounded-full p-3 hover:bg-muted"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <h2 className="text-lg font-extrabold first-letter:uppercase">
          {monthTitle}
        </h2>
        {nextMonth ? (
          <Link
            href={localHref(
              filtersHref({ ...filters, all: false, month: nextMonth }),
            )}
            transitionTypes={GO}
            aria-label={t.filters.nextMonth}
            className="rounded-full p-3 hover:bg-muted"
          >
            <ChevronRight className="size-5" />
          </Link>
        ) : (
          // Mantiene el título centrado cuando no hay mes siguiente.
          <span className="size-11" />
        )}
      </div>
      {!view && (
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-0 flex-[2_1_10rem]">
            <span className="sr-only">{t.filters.searchLabel}</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.filters.search}
              className="h-11 pl-9 md:text-base"
            />
          </label>
          <label className="min-w-0 flex-[1_1_10rem]">
            <span className="sr-only">{t.filters.categoryLabel}</span>
            <select
              value={filters.category}
              onChange={(e) =>
                router.replace(
                  localHref(
                    filtersHref({ ...filters, q, category: e.target.value }),
                  ),
                  { scroll: false },
                )
              }
              className={`${selectClassName} md:text-base!`}
            >
              <option value="">{t.filters.all}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
              <option value="none">{t.common.uncategorized}</option>
            </select>
          </label>
        </div>
      )}
    </div>
  );
}
