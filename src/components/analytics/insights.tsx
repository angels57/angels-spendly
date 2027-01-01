"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/i18n/provider";
import type { Insight, Metric } from "@/lib/analytics/insights";
import type { Filters } from "@/lib/analytics/reports";
import { Card, Loaded, useCode, useFormat, useText } from "./parts";
import { useReport } from "./use-report";

type Report = {
  metrics: Metric[];
  insights: Insight[] | null;
  state: "few" | "off" | "ready" | "quota" | "available" | "failed";
};
const KINDS = ["observation", "hypothesis", "test"] as const;

export function Insights({ filters }: { filters: Filters }) {
  const t = useText().insights;
  const f = useFormat();
  const code = useCode();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const url =
    "/api/analytics/insights?" +
    new URLSearchParams({ ...filters, locale }).toString();
  const { report, reload } = useReport<Report>(url);

  async function generate() {
    setBusy(true);
    // El resultado, también si falla, se vuelve a leer del servidor.
    await fetch(url, { method: "POST", cache: "no-store" }).catch(() => null);
    setBusy(false);
    reload();
  }
  function label(id: string) {
    const [base, release] = id.split("@");
    const name =
      t.metrics[base as keyof typeof t.metrics] ??
      base.split(":").map(code).join(" · ");
    return release ? `${name} (${release})` : name;
  }

  return (
    <Loaded report={report}>
      {({ metrics, insights, state }) => {
        const figure = (metric?: Metric) =>
          metric &&
          `${label(metric.id)}: ${f.percent(metric.value)} · ${t.group(metric.group)}`;
        return (
          <div className="flex flex-col gap-4">
            <Card title={t.title} hint={t.hint}>
              <p role="status">{t.states[state]}</p>
              {state === "available" && (
                <Button
                  className="h-11 self-start"
                  disabled={busy}
                  onClick={() => void generate()}
                >
                  {busy && <Loader2 className="animate-spin" />}
                  {t.generate}
                </Button>
              )}
              {KINDS.map((kind) => {
                const items = insights?.filter((i) => i.kind === kind) ?? [];
                return (
                  items.length > 0 && (
                    <div key={kind}>
                      <h3 className="font-bold">{t.kinds[kind]}</h3>
                      <ul className="divide-y">
                        {items.map((item, i) => (
                          <li key={i} className="py-2">
                            {item.text}
                            <span className="block text-xs text-muted-foreground">
                              {figure(
                                metrics.find((m) => m.id === item.metric),
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                );
              })}
            </Card>
            {metrics.length > 0 && (
              <Card title={t.local} hint={t.localHint}>
                <ul className="divide-y">
                  {metrics.map((metric) => (
                    <li key={metric.id} className="py-2 tabular-nums">
                      {figure(metric)}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}
