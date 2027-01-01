"use client";

import { useEffect, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { analyticsText } from "@/i18n/analytics";
import { useLocale } from "@/i18n/provider";
import { track } from "@/lib/analytics/capture";
import { advisor } from "@/lib/analytics/personalization";

/** Ofrece escribir tras varios fallos de voz. No toca el borrador. */
export function Suggestion({ onAccept }: { onAccept: () => void }) {
  const t = analyticsText[useLocale()].suggestion;
  const current = useSyncExternalStore(
    advisor.subscribe,
    advisor.offer,
    () => null,
  );
  // El grupo de control llega al mismo punto y no ve nada.
  const offer = current?.variant === "A" ? null : current;
  const extras = offer && { rule: offer.id, ruleVersion: offer.version };

  useEffect(() => {
    if (!current || !advisor.claim()) return;
    const { id: rule, version: ruleVersion, experiment, variant } = current;
    if (experiment && variant)
      track(
        "experiment",
        "exposure",
        { rule, ruleVersion, experiment, variant },
        true,
      );
    if (variant === "A") advisor.close();
    else track("suggestion", "suggestion_shown", { rule, ruleVersion }, true);
  }, [current]);

  if (!extras) return null;
  function answer(action: "suggestion_accepted" | "suggestion_dismissed") {
    track("suggestion", action, extras!);
    advisor.close();
  }
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-x-2 rounded-xl bg-muted py-1 pr-1 pl-3 text-sm"
    >
      <p className="font-semibold">{t.question}</p>
      <div className="flex items-center">
        <Button
          type="button"
          variant="ghost"
          className="h-11 font-bold text-primary"
          onClick={() => {
            answer("suggestion_accepted");
            onAccept();
          }}
        >
          {t.accept}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={t.dismiss}
          onClick={() => answer("suggestion_dismissed")}
        >
          <X />
        </Button>
      </div>
    </div>
  );
}
