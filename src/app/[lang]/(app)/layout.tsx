import { GO } from "@/components/page-motion";
import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { SyncHeaderProvider, SyncHeaderSlot } from "@/components/offline-queue";
import { ScreenGuide } from "@/components/screen-guide";
import { Settings } from "lucide-react";
import { AnalyticsLoader } from "@/components/analytics-provider";
import { featureOn } from "@/lib/analytics/flags";
import { AppNav } from "@/components/app-nav";
import { DockProvider } from "@/components/quick-dock";
import { InstallPrompt, OfflineGuard } from "@/components/pwa";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveList, getCurrentUser } from "@/lib/data";
import { getDictionary, getLocalHref } from "@/i18n/server";

export default function AppLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <main className="spendly-shell">
      {/* Recibe la cuenta como promesa, sin Suspense: dentro de un límite React
          lo hidrata al final y se pierden los primeros clics. */}
      <AnalyticsLoader setup={analyticsSetup()} />
      <DockProvider>
        <SyncHeaderProvider>
          <div id="app-scroll">
            <div className="shell-header">
              <Suspense fallback={<Skeleton className="h-11 w-40" />}>
                <AppHeader />
              </Suspense>
            </div>
            <div className="app-content">{children}</div>
            <div className="shell-install">
              <InstallPrompt />
            </div>
          </div>
        </SyncHeaderProvider>
      </DockProvider>
      <AppNav />
    </main>
  );
}

async function analyticsSetup() {
  const { id: owner } = await getCurrentUser();
  if (!featureOn("capture")) return null;
  const optional = ["friction", "heatmap", "personalization"] as const;
  return { owner, features: optional.filter(featureOn).join() };
}

async function AppHeader() {
  const [to, t, list, user] = await Promise.all([
    getLocalHref(),
    getDictionary(),
    getActiveList(),
    getCurrentUser(),
  ]);
  return (
    <header className="flex items-center gap-2">
      <Image
        src="/icons/icon-192.png"
        alt=""
        width={36}
        height={36}
        className="rounded-xl"
        priority
      />
      <p className="min-w-0 flex-1 truncate text-lg font-extrabold tracking-tight">
        {list.name}
      </p>
      <span className="text-xs font-bold tracking-wide text-muted-foreground">
        {list.currency}
      </span>
      <OfflineGuard
        verifiedAt={user.verifiedAt}
        scope={{ userId: user.id, listId: list.id, currency: list.currency }}
      />
      <SyncHeaderSlot />
      <ScreenGuide />
      <Link
        transitionTypes={GO}
        href={to("/settings")}
        data-action="nav_settings"
        aria-label={t.common.settings}
        className="-mr-2 flex size-11 items-center justify-center rounded-full transition-colors hover:bg-muted"
      >
        <Settings size={21} strokeWidth={1.8} />
      </Link>
    </header>
  );
}
