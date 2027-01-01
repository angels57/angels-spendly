"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import type { Route } from "@/lib/analytics/catalog";
import { advisor } from "@/lib/analytics/personalization";
import {
  captureOff,
  parsePreference,
  rawPreference,
  savePreference,
  setCaptureOff,
  subscribePreference,
} from "@/lib/analytics/preference";
import { activeRules } from "@/lib/analytics/rule-admin";
import { purgeOthers, purgeQueue } from "@/lib/analytics/queue";
import { forgetSession, startRuntime } from "@/lib/analytics/runtime";

export function usePreference(owner: string) {
  const raw = useSyncExternalStore(
    subscribePreference,
    () => rawPreference(owner),
    () => null,
  );
  return { raw, preference: parsePreference(raw) };
}

/** Sin reglas vigentes, o sin conexión, no se sugiere nada. */
async function loadRules(signal: AbortSignal) {
  try {
    const response = await fetch("/api/analytics/rules", {
      cache: "no-store",
      signal,
    });
    const rules = activeRules(response.ok ? await response.json() : []);
    if (!signal.aborted) advisor.start(rules);
  } catch {
    // La interfaz habitual.
  }
}

/** Observador de la app. Sin permiso en este dispositivo no hace nada. */
export function AnalyticsProvider({
  owner,
  route,
  features = "",
}: {
  owner: string;
  route?: Route;
  /** Detecciones encendidas, separadas por comas. */
  features?: string;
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
    // El Inicio sin conexión no puede preguntar: recuerda el último apagado.
    if (route && captureOff()) return;
    if (!preference) {
      void purgeOthers(owner).catch(() => {});
      return;
    }
    // La decisión se tomó sin red: se confirma en cuanto se pueda.
    const confirm = () => {
      if (preference.unsynced && navigator.onLine)
        void savePreference(owner, preference);
    };
    // Tras un cambio ya lo está confirmando Ajustes.
    if (first) confirm();
    if (!preference.enabled) {
      forgetSession();
      void purgeQueue(owner);
      window.addEventListener("online", confirm);
      return () => window.removeEventListener("online", confirm);
    }
    const advise =
      preference.personalization && features.includes("personalization");
    const started = startRuntime({
      owner,
      preference,
      route,
      features: features.split(","),
      onEvent: advise ? advisor.observe : undefined,
    });
    runtime.current = started;
    started.view(path.current, true);
    const abort = new AbortController();
    // También al volver: una pausa o un apagado llegan a la app ya abierta.
    const load = () => {
      if (document.visibilityState === "visible") void loadRules(abort.signal);
    };
    if (advise) {
      load();
      document.addEventListener("visibilitychange", load, abort);
    }
    window.addEventListener("online", confirm);
    return () => {
      window.removeEventListener("online", confirm);
      abort.abort();
      advisor.stop();
      runtime.current = null;
      started.stop();
    };
  }, [owner, raw, route, features]);

  useEffect(() => {
    path.current = pathname;
    runtime.current?.view(pathname, false);
  }, [pathname]);

  return null;
}

type Setup = { owner: string; features: string };

export function AnalyticsLoader({ setup }: { setup: Promise<Setup | null> }) {
  const [ready, setReady] = useState<Setup | null>(null);
  useEffect(() => {
    let live = true;
    setup.then(
      (value) => {
        if (!live) return;
        setCaptureOff(!value);
        // Captura apagada: tampoco queda nada en espera en el dispositivo.
        if (!value) void purgeOthers("").catch(() => {});
        setReady(value);
      },
      () => {}, // Sin sesión: el layout ya redirige.
    );
    return () => {
      live = false;
    };
  }, [setup]);
  return ready && <AnalyticsProvider {...ready} />;
}
