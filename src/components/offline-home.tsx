"use client";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useLocale, useT } from "@/i18n/provider";
import { cashLabels } from "@/i18n/cash";
import { formatMoney } from "@/lib/money";
import { toISODate } from "@/lib/parser";
import { readSavedHome } from "@/lib/offline/session";
import { activeOperations, type Session } from "@/lib/offline/submit";
import { drain } from "@/lib/offline/sync";
import { project } from "@/lib/offline/project";
import type { Scope } from "@/lib/offline/model";
import { useOfflineSession } from "./offline-settings";
import { AnalyticsProvider } from "./analytics-provider";
import { OfflineSync } from "./offline-sync";
import { OfflineQueue } from "./offline-queue";
import { LocalHome } from "./offline-context";
import { DashboardFeed } from "./dashboard-feed";
import { DockProvider } from "./quick-dock";
import { PersonalLoans } from "./personal-loans";

export function OpeningHome() {
  const t = useT().offline;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      console.warn("offline_storage_timeout");
      setSlow(true);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="mx-auto max-w-sm px-5 py-10 text-center" role="status">
      <p>{slow ? t.slow : t.opening}</p>
      {slow && (
        <button
          className="mt-3 min-h-11 underline"
          onClick={() => location.reload()}
        >
          {t.retry}
        </button>
      )}
    </div>
  );
}

const subscribeHydration = () => () => {};

export function OfflineHome({
  scope,
  children,
}: {
  scope: Scope;
  children?: ReactNode;
}) {
  const session = useOfflineSession(scope);
  const t = useT();
  const hydrating = useSyncExternalStore(
    subscribeHydration,
    () => false,
    () => true,
  );
  // El HTML del servidor permanece visible, pero los formularios no se
  // pueden usar hasta elegir una sola vía de envío en el dispositivo.
  if (session === undefined)
    return hydrating && children ? (
      <div className="contents" inert>
        {children}
      </div>
    ) : (
      <OpeningHome />
    );
  if (session === "locked")
    return <p role="alert">{t.settings.deviceLocked}</p>;
  return session ? (
    <SavedHome session={session} key={session.generation}>
      {children}
    </SavedHome>
  ) : (
    (children ?? null)
  );
}

function SavedHome({
  session,
  children,
}: {
  session: Session;
  children?: ReactNode;
}) {
  const { scope, hooks } = session;
  const t = useT();
  const locale = useLocale();
  const labels = cashLabels[locale];
  const [today, setToday] = useState(() => toISODate(new Date()));
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    function update() {
      setToday(toISODate(new Date()));
      setOnline(navigator.onLine);
    }
    const timer = setInterval(update, 30000);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  // Las acciones en línea (edición, fechas y categorías) refrescan el árbol
  // del servidor. Traer también su instantánea al cambiar esas props.
  useEffect(() => {
    if (children && navigator.onLine) void drain(scope, hooks).catch(() => {});
  }, [children, scope, hooks]);
  const data = useLiveQuery(
    () =>
      readSavedHome(session).catch((error) => {
        console.warn("offline_home_read", error?.name, error?.inner?.name);
        return null;
      }),
    [session],
  );
  if (data === undefined) return <OpeningHome />;
  if (!data) return <p role="alert">{t.settings.deviceError}</p>;
  const { base, rows } = data;
  const view = project(base, activeOperations(rows), today);
  const { currency } = scope;
  const money = (cents: number) => formatMoney(cents, currency, locale);
  const month = today.slice(0, 7);
  return (
    <LocalHome.Provider
      value={{
        session,
        view,
        rows,
        today,
        online,
        limited: !children || !online,
      }}
    >
      {children ?? (
        <main className="spendly-shell">
          <OfflineSync scope={scope} hooks={hooks} />
          <AnalyticsProvider owner={scope.userId} route="/" />
          <DockProvider>
            <div id="app-scroll">
              <div className="shell-header">
                <header className="flex items-center justify-between">
                  <h1 className="text-lg font-extrabold">{t.nav.home}</h1>
                  <OfflineQueue />
                </header>
              </div>
              <div className="app-content">
                <div className="home-layout">
                  <div className="home-summary">
                    <section className="spend-card">
                      <div className="spend-main">
                        <h2>
                          {labels.actual} · {currency}
                        </h2>
                        <strong>{money(view.balanceCents)}</strong>
                        <p>
                          {labels.income} {money(view.incomeCents)} ·{" "}
                          {labels.expenses} {money(view.spentCents)}
                        </p>
                      </div>
                    </section>
                    <PersonalLoans
                      loans={view.loans}
                      currency={currency}
                      today={today}
                      balance={view.balanceCents}
                    />
                    {view.dues.length > 0 && (
                      <section className="rounded-2xl border bg-card p-4 text-sm">
                        <b>
                          {labels.total} ·{" "}
                          {money(
                            view.dues.reduce((sum, d) => sum + d.cents, 0),
                          )}
                        </b>
                        {view.dues.map((d, i) => (
                          <p key={i}>
                            {d.day} · {d.label} · {money(d.cents)}
                          </p>
                        ))}
                      </section>
                    )}
                  </div>
                  <DashboardFeed
                    owner={scope.userId}
                    personal={view.loans}
                    hideAmounts={false}
                    recent={[]}
                    firstUse={false}
                    selectedMonth={month}
                    categories={view.categories}
                    history={{ notes: {}, words: {} }}
                    currency={currency}
                    today={today}
                    month={month}
                    spentThisMonth={{}}
                  />
                </div>
              </div>
            </div>
          </DockProvider>
        </main>
      )}
    </LocalHome.Provider>
  );
}
