import { Suspense } from "react";
import type { Metadata } from "next";
import { AnalyticsPanel } from "@/components/analytics/panel";
import { PageMotion } from "@/components/page-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { analyticsText } from "@/i18n/analytics";
import { getLocale } from "@/i18n/server";
import { requireAnalyticsAdmin } from "@/lib/analytics/admin";
import { featureOn } from "@/lib/analytics/flags";
import { readFilters } from "@/lib/analytics/reports";

type Props = { searchParams: Promise<Record<string, unknown>> };

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: analyticsText[await getLocale()].panel.title,
    robots: { index: false },
  };
}

export default function AnalyticsPage({ searchParams }: Props) {
  return (
    <PageMotion>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Panel searchParams={searchParams} />
      </Suspense>
    </PageMotion>
  );
}

// El HTML solo lleva los filtros. Las cifras se piden después de montar, para
// que ni el historial ni la caché conserven un informe.
async function Panel({ searchParams }: Props) {
  await requireAnalyticsAdmin();
  const params = await searchParams;
  const optional = ["heatmap", "rules", "insights", "experiments"] as const;
  return (
    <AnalyticsPanel
      filters={readFilters(params)}
      tab={params.tab}
      hidden={optional.filter((name) => !featureOn(name))}
    />
  );
}
