"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import type { Route } from "@/lib/analytics/catalog";
import {
  parsePreference,
  rawPreference,
  savePreference,
  subscribePreference,
} from "@/lib/analytics/preference";
import { purgeQueue } from "@/lib/analytics/queue";
import { forgetSession, startRuntime } from "@/lib/analytics/runtime";

export function usePreference(owner: string) {
  const raw = useSyncExternalStore(
    subscribePreference,
    () => rawPreference(owner),
    () => null,
  );
  return { raw, preference: parsePreference(raw) };
}

/** Observador de la app. Sin permiso en este dispositivo no hace nada. */
export function AnalyticsProvider({
  owner,
  route,
}: {
  owner: string;
  route?: Route;
}) {
  const pathname = usePathname();
  const { raw } = usePreference(owner);
  const runtime = useRef<ReturnType<typeof startRuntime> | null>(null);
  const path = useRef(pathname);
  const mounted = useRef(false);

  useEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    const preference = parsePreference(raw);
    if (!preference) return;
    if (!preference.enabled) {
      forgetSession();
      void purgeQueue(owner);
      // La decisión se tomó sin red: se confirma en cuanto se pueda.
      const confirm = () => {
        if (preference.unsynced && navigator.onLine)
          void savePreference(owner, preference);
      };
      // Tras un cambio ya lo está confirmando Ajustes.
      if (first) confirm();
      window.addEventListener("online", confirm);
      return () => window.removeEventListener("online", confirm);
    }
    const started = startRuntime({ owner, preference, route });
    runtime.current = started;
    started.view(path.current, true);
    return () => {
      runtime.current = null;
      started.stop();
    };
  }, [owner, raw, route]);

  useEffect(() => {
    path.current = pathname;
    runtime.current?.view(pathname, false);
  }, [pathname]);

  return null;
}

export function AnalyticsLoader({ owner }: { owner: Promise<string | null> }) {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    owner.then(
      (value) => {
        if (live) setId(value);
      },
      () => {}, // Sin sesión: el layout ya redirige.
    );
    return () => {
      live = false;
    };
  }, [owner]);
  return id && <AnalyticsProvider owner={id} />;
}
