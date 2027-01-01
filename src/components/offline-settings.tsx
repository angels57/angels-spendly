"use client";

import { unstable_rethrow } from "next/navigation";
import { liveQuery, type Subscription } from "dexie";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LogOut } from "lucide-react";
import { useLocale, useT } from "@/i18n/provider";
import { purgeOthers } from "@/lib/analytics/queue";
import { signOut } from "@/app/[lang]/login/actions";
import {
  activate,
  deviceEnabled,
  forget,
  pendingCount,
  prepareSignOut,
  readAccess,
  sessionChannel,
  verifySession,
} from "@/lib/offline/session";
import { sameScope } from "@/lib/offline/store";
import { drain } from "@/lib/offline/sync";
import type { Scope } from "@/lib/offline/model";
import { OfflineSync } from "./offline-sync";
import { Button } from "./ui/button";

function subscribeDevice(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(sessionChannel, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(sessionChannel, listener);
  };
}

type Session = Awaited<ReturnType<typeof readAccess>>;
export function useOfflineSession({ userId, listId, currency }: Scope) {
  const enabled = useSyncExternalStore<boolean | undefined>(
    subscribeDevice,
    deviceEnabled,
    () => undefined,
  );
  // undefined mientras se resuelve el ámbito. null confirma el modo normal.
  const [resolved, setResolved] = useState<{
    scope: Scope;
    session: Session;
  }>();
  const observeControl = enabled || !!resolved;
  useEffect(() => {
    if (!observeControl) return;
    const expected = { userId, listId, currency };
    let channel: BroadcastChannel | undefined;
    let subscription: Subscription;
    function observe() {
      subscription?.unsubscribe();
      function resolve(session: Session) {
        setResolved((current) =>
          current &&
          sameScope(current.scope, expected) &&
          (current.session === session ||
            (current.session &&
              session &&
              current.session !== "locked" &&
              session !== "locked" &&
              current.session.generation === session.generation))
            ? current
            : { scope: expected, session },
        );
      }
      subscription = liveQuery(() => readAccess(expected)).subscribe({
        next: resolve,
        error: () => resolve("locked"),
      });
    }
    observe();
    try {
      channel = new BroadcastChannel(sessionChannel);
      channel.onmessage = observe;
    } catch {
      /* IndexedDB observation still works. */
    }
    return () => {
      channel?.close();
      subscription.unsubscribe();
    };
  }, [userId, listId, currency, observeControl]);
  if (enabled === undefined) return undefined;
  if (!observeControl) return null;
  return resolved && sameScope(resolved.scope, { userId, listId, currency })
    ? resolved.session
    : undefined;
}

export function OfflineGuard({
  scope,
  verifiedAt,
}: {
  scope: Scope;
  verifiedAt: number;
}) {
  const session = useOfflineSession(scope);
  const { userId, listId, currency } = scope;
  useEffect(() => {
    void verifySession({ userId, listId, currency }, verifiedAt).catch(() => {
      /* Keep the online layout usable. */
    });
  }, [userId, listId, currency, verifiedAt]);
  return session && session !== "locked" ? (
    <OfflineSync scope={session.scope} hooks={session.hooks} />
  ) : null;
}

function ShellStatus() {
  const locale = useLocale();
  const t = useT().settings;
  const [ready, setReady] = useState<boolean>();
  useEffect(() => {
    let active = true;
    void prepareShell(locale).then((ok) => {
      if (active) setReady(ok);
    });
    return () => {
      active = false;
    };
  }, [locale]);
  if (ready === undefined) return null;
  return ready ? (
    <p role="status">{t.deviceReady}</p>
  ) : (
    <p role="alert">{t.deviceError}</p>
  );
}

export function OfflineSettings({
  scope,
  enabled = process.env.NEXT_PUBLIC_OFFLINE_ENABLED !== "false",
}: {
  scope: Scope;
  enabled?: boolean;
}) {
  const locale = useLocale();
  const t = useT().settings;
  const access = useOfflineSession(scope);
  const session = access === "locked" ? null : access;
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch (error) {
      unstable_rethrow(error);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function leave(discard = false) {
    try {
      await prepareSignOut(scope, discard);
    } catch (e) {
      if (e instanceof Error && e.message === "pending") {
        setCount(await pendingCount(scope));
        return;
      }
      throw e;
    }
    void purgeOthers("").catch(() => {});
    await signOut(scope.userId);
  }
  return (
    <>
      {enabled && access !== "locked" && session !== undefined && (
        <div className="space-y-2 p-3 text-sm">
          <p>{t.devicePrivacy}</p>
          {session && <ShellStatus key={session.generation + locale} />}
          {session ? (
            <Button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await forget(scope, false);
                })
              }
            >
              {t.deviceDisable}
            </Button>
          ) : (
            <Button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (!(await prepareShell(locale)))
                    throw new Error("offline_shell");
                  await activate(scope);
                })
              }
            >
              {t.deviceEnable}
            </Button>
          )}
        </div>
      )}
      <form action={() => run(() => leave())}>
        {count > 0 ? (
          <div className="flex flex-wrap gap-2 p-3">
            <p role="alert" className="w-full">
              {t.devicePending(count)}
            </p>
            <Button
              type="button"
              disabled={busy || !session}
              onClick={() =>
                run(async () => {
                  if (!session) return;
                  await drain(session.scope, session.hooks);
                  await leave();
                })
              }
            >
              {t.deviceSync}
            </Button>
            <Button
              type="button"
              disabled={busy}
              variant="outline"
              onClick={() => setCount(0)}
            >
              {t.deviceCancel}
            </Button>
            <Button
              type="button"
              disabled={busy}
              variant="destructive"
              onClick={() => run(() => leave(true))}
            >
              {t.deviceDiscard}
            </Button>
          </div>
        ) : (
          <Button
            disabled={busy}
            type="submit"
            variant="ghost"
            className="h-11 w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut />
            {t.signOut}
          </Button>
        )}
        {error && <p role="alert">{t.deviceError}</p>}
      </form>
    </>
  );
}

export async function prepareShell(locale: "es" | "en"): Promise<boolean> {
  if (!navigator.serviceWorker || process.env.NODE_ENV !== "production")
    return false;
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    function finish(ok: boolean) {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ok);
    }
    const timer = setTimeout(() => finish(false), 30000);
    channel.port1.onmessage = ({ data }) => finish(data === true);
    navigator.serviceWorker.ready
      .then(({ active }) => {
        if (!active) return finish(false);
        active.postMessage({ type: "prepare-shell", locale }, [channel.port2]);
      })
      .catch(() => finish(false));
  });
}
