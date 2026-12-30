"use client";

import { liveQuery } from "dexie";
import { useEffect } from "react";
import type { Scope } from "@/lib/offline/model";
import { drain, nextWake, type SyncHooks } from "@/lib/offline/sync";

export function OfflineSync({
  scope,
  hooks,
}: {
  scope: Scope;
  hooks: SyncHooks;
}) {
  useEffect(() => {
    let closed = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout>;
    const active = {
      ...hooks,
      guard: async () => !closed && (!hooks.guard || (await hooks.guard())),
    };
    function schedule(wake: number) {
      clearTimeout(timer);
      if (!closed && !running && Number.isFinite(wake))
        timer = setTimeout(
          run,
          Math.min(60000, Math.max(0, wake - Date.now())),
        );
    }
    async function run() {
      if (closed || running) return;
      running = true;
      clearTimeout(timer);
      let wake = Infinity;
      try {
        if (await active.guard()) {
          await drain(scope, active);
          if (await active.guard()) wake = await nextWake(scope);
        }
      } catch {
        // IndexedDB may be temporarily unavailable. Leave durable leases intact.
        wake = Date.now() + 30000;
      } finally {
        running = false;
        schedule(wake);
      }
    }
    function visible() {
      if (document.visibilityState === "visible") void run();
    }
    const subscription = liveQuery(() => nextWake(scope)).subscribe({
      next: schedule,
      error: () => schedule(Date.now() + 30000),
    });
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", visible);
    void run();
    return () => {
      closed = true;
      subscription.unsubscribe();
      clearTimeout(timer);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [scope, hooks]);
  return null;
}
