"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Filters, SessionRow, TimelineRow } from "@/lib/analytics/reports";
import { Card, Loaded, useCode, useFormat, useText } from "./parts";
import { reportUrl, useReport } from "./use-report";

type Page<T> = { rows: T[]; more: boolean };

export function Sessions({ filters }: { filters: Filters }) {
  const t = useText();
  const f = useFormat();
  const [cursors, setCursors] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const before = cursors.at(-1);
  const { report } = useReport<Page<SessionRow>>(
    reportUrl("sessions", filters, before ? { before } : {}),
  );
  if (open)
    return <Timeline key={open} session={open} onBack={() => setOpen(null)} />;
  return (
    <Card title={t.tabs.sessions} hint={t.sessionsHint}>
      <Loaded report={report}>
        {({ rows, more }) => (
          <>
            {rows.length === 0 && <p>{t.noData}</p>}
            <ul className="divide-y">
              {rows.map((row) => (
                <li key={row.sessionId}>
                  <button
                    type="button"
                    className="flex min-h-14 w-full flex-wrap items-center justify-between gap-x-3 py-2 text-left hover:bg-muted"
                    onClick={() => setOpen(row.sessionId)}
                  >
                    <span className="font-semibold">
                      {f.time(row.startedAt)}
                    </span>
                    <span className="text-muted-foreground">
                      {[
                        t.devices[row.device as keyof typeof t.devices],
                        row.release,
                        t.clickCount(row.clicks),
                        f.duration(row.activeMs),
                        row.saved && t.saved,
                        row.pending && t.pending,
                        row.voiceFailures > 0 &&
                          t.failureCount(row.voiceFailures),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Pager
              previous={cursors.length > 0}
              next={more}
              onPrevious={() => setCursors(cursors.slice(0, -1))}
              onNext={() => setCursors([...cursors, rows.at(-1)!.startedAt])}
            />
          </>
        )}
      </Loaded>
    </Card>
  );
}

function Timeline({
  session,
  onBack,
}: {
  session: string;
  onBack: () => void;
}) {
  const t = useText();
  const f = useFormat();
  const code = useCode();
  const [cursors, setCursors] = useState<number[]>([]);
  const { report } = useReport<Page<TimelineRow>>(
    "/api/analytics/report?" +
      new URLSearchParams({
        view: "timeline",
        session,
        after: String(cursors.at(-1) ?? -1),
      }),
  );
  return (
    <Card title={t.timeline} hint={t.timelineHint}>
      <Button variant="outline" className="h-11 self-start" onClick={onBack}>
        {t.back}
      </Button>
      <Loaded report={report}>
        {({ rows, more }) => (
          <>
            <ol className="divide-y">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap justify-between gap-x-3 py-2"
                >
                  <span>
                    <b>{code(row.action)}</b>
                    {row.target && ` · ${code(row.target)}`}
                    {row.activeMs !== null && ` · ${f.duration(row.activeMs)}`}
                  </span>
                  <span className="text-muted-foreground">
                    {row.route} · {f.time(row.at)}
                  </span>
                </li>
              ))}
            </ol>
            <Pager
              previous={cursors.length > 0}
              next={more}
              onPrevious={() => setCursors(cursors.slice(0, -1))}
              onNext={() => setCursors([...cursors, rows.at(-1)!.seq])}
            />
          </>
        )}
      </Loaded>
    </Card>
  );
}

function Pager({
  previous,
  next,
  onPrevious,
  onNext,
}: {
  previous: boolean;
  next: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const t = useText();
  if (!previous && !next) return null;
  return (
    <div className="flex justify-between gap-2">
      <Button
        variant="outline"
        className="h-11"
        disabled={!previous}
        onClick={onPrevious}
      >
        {t.previous}
      </Button>
      <Button
        variant="outline"
        className="h-11"
        disabled={!next}
        onClick={onNext}
      >
        {t.next}
      </Button>
    </div>
  );
}
