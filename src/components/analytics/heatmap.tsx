"use client";

import { useState } from "react";
import { LAYOUTS, SURFACES } from "@/lib/analytics/catalog";
import { COLUMNS, ROWS } from "@/lib/analytics/heatmap";
import type { Filters, Heat } from "@/lib/analytics/reports";
import { Card, fieldClass, Loaded, useText } from "./parts";
import { reportUrl, useReport } from "./use-report";

export function Heatmap({ filters }: { filters: Filters }) {
  const t = useText();
  const [surface, setSurface] = useState<(typeof SURFACES)[number]>("content");
  const [layout, setLayout] = useState<(typeof LAYOUTS)[number]>("narrow");
  const { report } = useReport<Heat>(
    reportUrl("heatmap", filters, { surface, layout }),
  );
  return (
    <Card title={t.tabs.heatmap} hint={t.heatmapHint}>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 font-semibold">
          {t.surface}
          <select
            className={fieldClass}
            value={surface}
            onChange={(e) =>
              setSurface(SURFACES.find((s) => s === e.target.value)!)
            }
          >
            {SURFACES.map((name) => (
              <option key={name} value={name}>
                {t.surfaces[name]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-semibold">
          {t.layout}
          <select
            className={fieldClass}
            value={layout}
            onChange={(e) =>
              setLayout(LAYOUTS.find((l) => l === e.target.value)!)
            }
          >
            {LAYOUTS.map((name) => (
              <option key={name} value={name}>
                {t.layouts[name]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {(!filters.route || !filters.release) && <p>{t.pickRoute}</p>}
      <Loaded report={report}>
        {(heat) => <Grid heat={heat} short={surface !== "content"} />}
      </Loaded>
    </Card>
  );
}

function Grid({ heat, short }: { heat: Heat; short: boolean }) {
  const t = useText();
  const max = Math.max(...heat.cells.map((c) => c.clicks), 1);
  return (
    <>
      {heat.cells.length === 0 ? (
        <p>{t.noData}</p>
      ) : (
        <div
          role="img"
          aria-label={heat.cells
            .map((c) => t.heatCell(c.x + 1, c.y + 1, c.clicks))
            .join(". ")}
          className="grid w-full max-w-xs gap-px rounded-xl border bg-muted p-1"
          style={{
            gridTemplateColumns: `repeat(${COLUMNS}, 1fr)`,
            gridTemplateRows: `repeat(${ROWS}, 1fr)`,
            aspectRatio: short ? "2 / 1" : "1 / 2",
          }}
        >
          {heat.cells.map((c) => (
            <span
              key={c.x + "," + c.y}
              title={t.heatCell(c.x + 1, c.y + 1, c.clicks)}
              className="rounded-[2px] bg-primary"
              style={{
                gridColumn: c.x + 1,
                gridRow: c.y + 1,
                opacity: 0.25 + 0.75 * (c.clicks / max),
              }}
            />
          ))}
        </div>
      )}
      {heat.hidden > 0 && <p>{t.hiddenClicks(heat.hidden)}</p>}
    </>
  );
}
