"use client";

import { rate, type Filters, type Summary } from "@/lib/analytics/reports";
import { Card, cell, useCode, useFormat, useText } from "./parts";

export type OverviewProps = { summary: Summary; filters: Filters };

export function Overview({ summary: s, filters }: OverviewProps) {
  const t = useText();
  const f = useFormat();
  const tiles = [
    [t.sessions, f.number(s.sessions)],
    [t.clicks, f.number(s.clicks)],
    [
      t.visible,
      s.sessions ? f.duration(s.activeMs / s.sessions) : t.noData,
      t.visibleHint,
    ],
    [t.conversion, f.percent(s.rate), t.conversionHint],
    [t.pending, f.number(s.pending), t.pendingHint],
    [t.saveFailures, f.number(s.saveFailures)],
  ];
  // Cada paso se compara con las sesiones que abrieron el registro.
  const steps = [
    [t.opened, s.starts],
    [t.voiceStarted, s.voice],
    [t.voiceHeard, s.heard],
    [t.voiceSaved, s.voiceSaved],
  ] as const;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {t.range(filters.from, filters.until)}
      </p>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {tiles.map(([label, value, hint]) => (
          <div key={label} className="rounded-2xl border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-extrabold tabular-nums">{value}</dd>
            {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
          </div>
        ))}
      </dl>
      <Card title={t.funnel} hint={t.funnelHint}>
        <ol className="flex flex-col gap-3">
          {steps.map(([label, value]) => {
            const share = rate(value, s.starts);
            return (
              <li key={label}>
                <div className="flex justify-between gap-2">
                  <span>{label}</span>
                  <span className="font-bold tabular-nums">
                    {f.number(value)} · {f.percent(share)}
                  </span>
                </div>
                <div aria-hidden className="h-2 rounded-full bg-muted">
                  <div
                    className="h-2 rounded-full bg-primary"
                    style={{ width: `${(share ?? 0) * 100}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
        <p>{t.voiceFailures(s.voiceFailures, s.voiceFailedSessions)}</p>
        <p>{t.manualAfterVoice(s.manualAfterVoice)}</p>
      </Card>
      <Friction summary={s} />
      <Card title={t.byRelease}>
        {s.releases.length === 0 ? (
          <p>{t.noData}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full tabular-nums">
              <thead>
                <tr className="border-b text-muted-foreground">
                  {[
                    t.release,
                    t.sessions,
                    t.voiceStarted,
                    t.voiceSaved,
                    t.toManual,
                    t.saved,
                  ].map((label) => (
                    <th key={label} scope="col" className={cell}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.releases.map((r) => (
                  <tr key={r.release} className="border-b last:border-0">
                    <th scope="row" className={cell}>
                      {r.release}
                    </th>
                    <td className={cell}>{f.number(r.sessions)}</td>
                    <td className={cell}>{f.number(r.voice)}</td>
                    <td className={cell}>
                      {f.number(r.voiceSaved)} ·{" "}
                      {f.percent(rate(r.voiceSaved, r.voice))}
                    </td>
                    <td className={cell}>{f.number(r.manualAfterVoice)}</td>
                    <td className={cell}>
                      {f.number(r.saved)} · {f.percent(rate(r.saved, r.starts))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// Un indicio (clics repetidos o sin respuesta) no prueba un fallo. Los errores
// y los resultados fallidos sí ocurrieron.
function Friction({ summary: s }: { summary: Summary }) {
  const t = useText();
  const f = useFormat();
  const code = useCode();
  const hint = ({ code }: { code: string }) => !code.startsWith("error_");
  const groups = [
    [t.hints, s.signals.filter(hint)],
    [
      t.confirmed,
      [
        ...[
          { code: "voice_failed", total: s.voiceFailures },
          { code: "save_failed", total: s.saveFailures },
        ]
          .filter(({ total }) => total > 0)
          .map((row) => ({ ...row, target: null })),
        ...s.signals.filter((signal) => !hint(signal)),
      ],
    ],
  ] as const;
  return (
    <Card title={t.friction} hint={t.frictionHint}>
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map(([title, rows]) => (
          <div key={title}>
            <h3 className="font-bold">{title}</h3>
            {rows.length === 0 && <p>{t.noData}</p>}
            <ul className="divide-y">
              {rows.map((row) => (
                <li
                  key={row.code + row.target}
                  className="flex justify-between gap-3 py-2"
                >
                  <span>
                    {code(row.code)}
                    {row.target && ` · ${code(row.target)}`}
                  </span>
                  <span className="text-right font-bold tabular-nums">
                    {f.number(row.total)}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {t.per100(f.decimal((row.total / s.sessions) * 100 || 0))}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}
