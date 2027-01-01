"use client";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { useT, useLocale } from "@/i18n/provider";
import {
  historyFor,
  removeDictation,
  type Dictation,
} from "@/lib/ai/dictation";

export function DictationHistory({ owner }: { owner: string }) {
  const t = useT().voice.logs;
  const [open, setOpen] = useState(false);
  const rows = useLiveQuery(
    async () =>
      open
        ? historyFor(owner)
            .toArray()
            .catch(() => null)
        : [],
    [owner, open],
  );
  return (
    <details
      data-private
      className="border-t p-4 text-sm"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold">{t.title}</summary>
      <p className="my-2 text-muted-foreground">{t.notice}</p>
      {rows === null ? (
        <p role="alert">{t.failed}</p>
      ) : rows?.length === 0 ? (
        <p>{t.empty}</p>
      ) : (
        rows?.map((row) => <Recording key={row.id} row={row} />)
      )}
      {!!rows?.length && (
        <button
          type="button"
          className="mt-3 min-h-11 text-destructive"
          onClick={() => {
            if (window.confirm(t.all))
              void removeDictation(owner).catch(() => toast.error(t.failed));
          }}
        >
          {t.clear}
        </button>
      )}
    </details>
  );
}
function Recording({ row }: { row: Dictation }) {
  const locale = useLocale();
  const t = useT().voice.logs;
  const [open, setOpen] = useState(false);
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    const { audio, ...details } = row;
    const audioLink = URL.createObjectURL(audio);
    const jsonLink = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              ...details,
              owner: undefined,
              mime: audio.type,
              bytes: audio.size,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const frame = requestAnimationFrame(() => setUrls([audioLink, jsonLink]));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(audioLink);
      URL.revokeObjectURL(jsonLink);
    };
  }, [row, open]);
  const ext = row.audio.type.includes("wav")
    ? "wav"
    : row.audio.type.includes("mp4")
      ? "m4a"
      : row.audio.type.includes("ogg")
        ? "ogg"
        : "webm";
  return (
    <details
      className="border-t py-3 break-words"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer">
        {new Date(row.created).toLocaleString(locale)} · {row.engine} ·{" "}
        {(row.durationMs / 1000).toFixed(1)} s
      </summary>
      {open && (
        <div className="mt-2 grid min-w-0 gap-2">
          {urls[0] && (
            <audio
              className="w-full min-w-0"
              preload="none"
              controls
              src={urls[0]}
            />
          )}
          {row.error && (
            <p>
              {t.error} · {row.error}
            </p>
          )}
          <p>
            <b>{t.raw}</b> · {row.raw || "—"}
          </p>
          <p>
            <b>{t.clean}</b> · {row.clean || "—"}
          </p>
          <p>
            {t.amount} · {row.amountCents ?? "—"}
          </p>
          {row.confirmed && (
            <p>
              <b>{t.confirmed}</b> · {row.confirmed.text} ·{" "}
              {(row.confirmed.amountCents / 100).toLocaleString(locale, {
                style: "currency",
                currency: row.confirmed.currency,
              })}
            </p>
          )}
          <p>
            {t.elapsed} · {row.elapsedMs} ms{" "}
            {row.firstMs != null && (
              <>
                {" "}
                · {t.latency} · {row.firstMs} ms
              </>
            )}
          </p>
          <details>
            <summary className="cursor-pointer">
              {t.events} ({row.events.length})
            </summary>
            <ol className="max-h-52 overflow-auto text-xs">
              {row.events.map((e, i) => (
                <li className="py-1" key={i}>
                  {e.ms} ms · {e.event} {e.text}
                </li>
              ))}
            </ol>
          </details>
          <div className="flex flex-wrap items-center gap-3">
            {urls[0] && (
              <>
                <a
                  className="underline"
                  href={urls[0]}
                  download={row.id + "." + ext}
                >
                  {t.audio}
                </a>
                <a
                  className="underline"
                  href={urls[1]}
                  download={row.id + ".json"}
                >
                  {t.json}
                </a>
              </>
            )}
            <button
              type="button"
              className="min-h-11 text-destructive"
              onClick={() => {
                if (window.confirm(t.confirm))
                  void removeDictation(row.owner, row.id).catch(() =>
                    toast.error(t.failed),
                  );
              }}
            >
              {t.remove}
            </button>
          </div>
        </div>
      )}
    </details>
  );
}
