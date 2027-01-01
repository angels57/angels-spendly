"use client";

import { useEffect, useState } from "react";
import { loadReport, type Report } from "@/lib/analytics/load";
import type { Filters } from "@/lib/analytics/reports";

export function reportUrl(
  view: string,
  filters: Filters,
  extra: Record<string, string> = {},
) {
  return (
    "/api/analytics/report?" +
    new URLSearchParams({ view, ...filters, ...extra }).toString()
  );
}

/** Datos del servidor mientras la página está a la vista y con conexión. */
export function useReport<T>(url: string) {
  const [state, setState] = useState<{ url: string; report: Report<T> }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let abort = new AbortController();
    async function load() {
      abort.abort();
      abort = new AbortController();
      const { signal } = abort;
      const report = await loadReport<T>(url, {
        online: navigator.onLine,
        signal,
      });
      if (!signal.aborted) setState({ url, report });
    }
    const offline = () => {
      abort.abort();
      setState({ url, report: { status: "offline", data: null } });
    };
    // Al salir se vacía: el navegador puede guardar la página entera.
    const leave = () => {
      abort.abort();
      setState(undefined);
    };
    const back = (event: PageTransitionEvent) => {
      if (event.persisted) void load();
    };
    const online = () => void load();
    void load();
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", back);
    return () => {
      leave();
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", back);
    };
  }, [url, attempt]);
  return {
    report: state?.url === url ? state.report : null,
    reload: () => setAttempt((n) => n + 1),
  };
}
