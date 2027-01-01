"use client";
import { workspaceText } from "@/i18n/workspace";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/provider";
import { isNewer, releases } from "@/lib/releases";

export function VersionInfo() {
  const locale = useLocale(),
    installed = releases[0].version;
  const [latest, setLatest] = useState<string | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch("/api/version", {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000),
          ]),
        });
        if (!response.ok) throw Error();
        const { version } = await response.json();
        if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version))
          throw Error();
        if (!controller.signal.aborted) setLatest(version);
      } catch {
        if (!controller.signal.aborted) setLatest("");
      }
    }
    void check();
    return () => controller.abort();
  }, [attempt]);
  return (
    <div className="space-y-2 p-4 text-sm">
      <p className="font-bold">
        {workspaceText[locale].current} · v{installed}
      </p>
      <div role="status">
        {latest === null ? (
          workspaceText[locale].checking
        ) : !latest ? (
          workspaceText[locale].failed
        ) : isNewer(latest, installed) ? (
          <button
            className="min-h-11 font-bold text-primary"
            onClick={() => location.reload()}
          >
            {workspaceText[locale].update} v{latest} ↻
          </button>
        ) : latest === installed ? (
          workspaceText[locale].latest
        ) : (
          workspaceText[locale].published + " · v" + latest
        )}
      </div>
      {latest !== null && !isNewer(latest, installed) && (
        <button
          className="min-h-11 font-semibold text-primary"
          onClick={() => {
            setLatest(null);
            retry((n) => n + 1);
          }}
        >
          {workspaceText[locale].check}
        </button>
      )}
      <details>
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">
          {workspaceText[locale].history}
        </summary>
        {releases.map((r) => (
          <p className="py-2" key={r.version}>
            <b>v{r.version}</b> · {r[locale]}
          </p>
        ))}
      </details>
    </div>
  );
}
