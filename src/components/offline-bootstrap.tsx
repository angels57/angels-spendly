"use client";
import { useEffect, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { readSession } from "@/lib/offline/session";
import { OfflineHome } from "./offline-home";

export function OfflineBootstrap({ children }: { children: ReactNode }) {
  const session = useLiveQuery(() => readSession().catch(() => null), []);
  useEffect(() => {
    const recover = () => location.reload();
    window.addEventListener("online", recover);
    return () => window.removeEventListener("online", recover);
  }, []);
  return session ? (
    <OfflineHome scope={session.scope} key={session.generation} />
  ) : (
    children
  );
}
