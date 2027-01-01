import { GO, PageMotion } from "@/components/page-motion";
import { DictationHistory } from "@/components/dictation-history";
import { VersionInfo } from "@/components/version-info";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ChartNoAxesCombined,
  ChevronRight,
  Download,
  Repeat,
} from "lucide-react";
import { OfflineSettings } from "@/components/offline-settings";
import { SettingsSkeleton } from "@/components/skeletons";
import { CurrencySettings } from "@/components/currency-settings";
import { OnDeviceAISettings } from "@/components/on-device-ai-settings";
import {
  AnalyticsSettings,
  InstallRow,
  LanguageSelect,
  ThemeSelect,
} from "@/components/settings";
import { PushSettings } from "@/components/push-settings";
import {
  getActiveList,
  getCurrentUser,
  getNotificationPrefs,
} from "@/lib/data";
import { isAnalyticsAdmin } from "@/lib/analytics/admin";
import { featureOn } from "@/lib/analytics/flags";
import { analyticsText } from "@/i18n/analytics";

import { APP_SHORT_NAME } from "@/lib/brand";
import { getDictionary, getLocale, getLocalHref } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).meta.settings };
}

export default function SettingsPage() {
  return (
    <PageMotion>
      <Suspense fallback={<SettingsSkeleton />}>
        <Settings />
      </Suspense>
    </PageMotion>
  );
}

async function Settings() {
  const [to, t] = await Promise.all([getLocalHref(), getDictionary()]);
  const text = analyticsText[await getLocale()];
  const [user, list, notificationPrefs, admin] = await Promise.all([
    getCurrentUser(),
    getActiveList(),
    getNotificationPrefs(),
    isAnalyticsAdmin(),
  ]);

  return (
    <div className="flex flex-col gap-4 pb-10">
      <h1 className="text-2xl font-extrabold tracking-tight">
        {t.common.settings}
      </h1>

      <Section title={t.settings.preferences}>
        <div className="p-4">
          <CurrencySettings
            // Si la moneda cambia en otro sitio, el selector se reinicia.
            key={list.currency}
            scope={{
              userId: user.id,
              listId: list.id,
              currency: list.currency,
            }}
          />
        </div>
        <div className="flex flex-col gap-2 px-4 py-3">
          <span className="text-sm font-semibold">{t.settings.language}</span>
          <LanguageSelect />
        </div>
        <div className="flex flex-col gap-2 px-4 py-3">
          <span className="text-sm font-semibold">{t.settings.theme}</span>
          <ThemeSelect />
        </div>
        <RowLink
          href={to("/recurring?from=settings")}
          icon={<Repeat className="size-5" />}
        >
          {t.settings.recurring}
        </RowLink>
      </Section>

      <Section title={t.notifications.title}>
        <div id="notifications">
          <PushSettings prefs={notificationPrefs} />
        </div>
      </Section>

      <Section title={t.settings.voice}>
        <OnDeviceAISettings />
        <DictationHistory key={user.id} owner={user.id} />
      </Section>

      {(featureOn("capture") || admin) && (
        <Section title={text.section}>
          {featureOn("capture") && (
            <AnalyticsSettings
              owner={user.id}
              suggestions={featureOn("personalization")}
            />
          )}
          {admin && (
            <RowLink
              href={to("/admin/analytics")}
              icon={<ChartNoAxesCombined className="size-5" />}
            >
              {text.openPanel}
            </RowLink>
          )}
        </Section>
      )}

      <Section title={t.settings.data}>
        <a
          href={to("/settings/export")}
          download
          className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted"
        >
          <Download className="size-5 text-muted-foreground" />
          <span className="flex flex-1 flex-col">
            <span className="font-semibold">{t.settings.export}</span>
            <span className="text-xs text-muted-foreground">
              {t.settings.exportHint}
            </span>
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </a>
        <div className="flex flex-col gap-2 px-4 py-3">
          <span className="text-sm font-semibold">
            {t.settings.install(APP_SHORT_NAME)}
          </span>
          <InstallRow />
        </div>
        <VersionInfo />
      </Section>
      <Section title={t.settings.account}>
        <div className="flex items-center gap-3 p-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-lg font-bold text-primary uppercase">
            {user.email.charAt(0)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{user.email}</p>
            <p className="text-sm text-muted-foreground">
              {t.settings.list(list.name)}
            </p>
          </div>
        </div>
        <OfflineSettings
          scope={{ userId: user.id, listId: list.id, currency: list.currency }}
        />
      </Section>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="px-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      <div className="flex flex-col divide-y overflow-hidden rounded-2xl border bg-card">
        {children}
      </div>
    </section>
  );
}

function RowLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link
      transitionTypes={GO}
      href={href}
      className="flex min-h-14 items-center gap-3 px-4 py-3 font-semibold transition-colors hover:bg-muted"
    >
      <span className="text-muted-foreground">{icon}</span>
      <span className="flex-1">{children}</span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Link>
  );
}
