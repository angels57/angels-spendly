"use client";
import { useEffect, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { readSession } from "@/lib/offline/session";
import { OfflineHome, OpeningHome } from "./offline-home";

export function OfflineBootstrap({ children }: { children: ReactNode }) {
  const session = useLiveQuery(
    () =>
      readSession().catch(() => {
        console.warn("offline_session_read");
        return null;
      }),
    [],
  );
  useEffect(() => {
    const abort = new AbortController();
    // Recarga solo cuando la página que no abrió ya responde, con el mismo
    // plazo que el service worker: el navegador avisa de que hay red un poco
    // antes de que funcione, y recargar entonces devuelve aquí.
    async function recover(waits: number[]) {
      for (const wait of waits) {
        await new Promise((resolve) => setTimeout(resolve, wait));
        if (abort.signal.aborted || !navigator.onLine) return;
        try {
          const response = await fetch(location.href, {
            cache: "no-store",
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(2000)]),
          });
          await response.arrayBuffer();
          if (response.ok && !abort.signal.aborted) return location.reload();
        } catch {}
      }
    }
    const online = () => void recover([0, 300, 1000, 3000]);
    window.addEventListener("online", online);
    // Si la red volvió antes de llegar aquí, ese aviso ya pasó. Un solo
    // intento por visita: tras recargar no se repite, para no entrar en bucle.
    const [visit] = performance.getEntriesByType(
      "navigation",
    ) as PerformanceNavigationTiming[];
    if (visit?.type !== "reload" && !location.pathname.endsWith("/offline"))
      void recover([0]);
    return () => {
      abort.abort();
      window.removeEventListener("online", online);
    };
  }, []);
  if (session === undefined) return <OpeningHome />;
  return session ? (
    <OfflineHome scope={session.scope} key={session.generation} />
  ) : (
    children
  );
}
