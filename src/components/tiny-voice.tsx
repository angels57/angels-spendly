"use client";
import { report } from "@/lib/analytics/journey";
import { DictationLog } from "@/lib/ai/dictation";
import type { VoiceProps } from "./voice-button";
import { useT } from "@/i18n/provider";
import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useTinyEnabled, setTinyEnabled } from "@/lib/ai/preference";
import { clearPack, hasPack, tinyMB } from "@/lib/ai/tinyasr-cache";
import { startCapture } from "@/lib/ai/voice-session";
import { cleanTranscript } from "@/lib/ai/transcript";

export function TinySettings() {
  const t = useT().voice.tiny;
  const enabled = useTinyEnabled();
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void hasPack()
      .catch(() => false)
      .then((value) => {
        if (live) setInstalled(value);
      });
    return () => {
      live = false;
    };
  }, []);
  async function remove() {
    setBusy(true);
    try {
      await clearPack();
      setInstalled(false);
    } catch {
      toast.error(t.failed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-2 border-t pt-3 text-sm">
      <label className="flex items-center justify-between gap-2">
        {t.title}
        <input
          type="checkbox"
          className="size-5 accent-primary"
          disabled={busy}
          checked={enabled}
          onChange={(e) => setTinyEnabled(e.target.checked)}
        />
      </label>
      <p className="text-xs text-muted-foreground">{t.detail(tinyMB)}</p>
      {installed && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={remove}
        >
          {t.remove}
        </Button>
      )}
    </div>
  );
}

export function TinyVoice({
  owner,
  onStart,
  onLive,
  onText,
  draft,
}: VoiceProps) {
  const logs = useT().voice.logs;
  const t = useT().voice.tiny;
  const [phase, setPhase] = useState<
    "loading" | "idle" | "recording" | "downloading"
  >("idle");

  const active = useRef<AbortController | null>(null);
  const stop = useRef<() => void>(() => {});
  const current = useRef({ draft, version: 0, onText });
  useEffect(() => {
    const prev = current.current;
    current.current = {
      draft,
      version: prev.version + Number(prev.draft !== draft),
      onText,
    };
  }, [draft, onText]);
  useEffect(() => {
    return () => active.current?.abort();
  }, []);
  async function click() {
    if (phase === "downloading") {
      active.current?.abort();
      active.current = null;
      setPhase("idle");
      return;
    }
    if (phase === "recording") {
      stop.current();
      setPhase("loading");
      return;
    }
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const log = new DictationLog(owner, "TinyASR", "es");
    let downloading = false;
    const version = current.current.version;
    const attempt = crypto.randomUUID();
    onStart();
    report({ attempt, type: "listen" });
    setPhase("loading");
    try {
      const raw = await startCapture(
        log,
        controller.signal,
        (finish) => {
          stop.current = finish;
          onLive("");
          setPhase("recording");
        },
        onLive,
        (busy) => {
          downloading = busy;
          setPhase(busy ? "downloading" : "loading");
        },
      );
      const text = cleanTranscript(raw, "es");
      await log.save(raw).catch(() => toast.error(logs.failed));
      if (controller.signal.aborted) return;
      report({ attempt, type: text ? "heard" : "unheard" });
      if (!text) {
        toast(t.silence);
        return;
      }
      if (current.current.version !== version) {
        if (!window.confirm(t.replace(text))) return;
      }
      current.current.onText(text, log.id);
    } catch (error) {
      if (!controller.signal.aborted)
        await log
          .save(
            "",
            error instanceof Error ? error.message.slice(0, 150) : "capture",
          )
          .catch(() => toast.error(logs.failed));
      if (!controller.signal.aborted) {
        report({ attempt, type: "unheard" });
        toast.error(downloading ? t.failed : t.error);
      }
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) {
        setPhase("idle");
        onLive(null);
      }
    }
  }
  const downloading = phase === "downloading";
  const recording = phase === "recording";
  return (
    <div className="relative">
      <Button
        data-action="voice_toggle"
        data-testid={phase === "idle" ? "voice-ready" : undefined}
        aria-label={downloading ? t.cancel : recording ? t.stop : t.start}
        type="button"
        size="icon"
        variant={recording ? "destructive" : "ghost"}
        className="size-11 rounded-2xl"
        disabled={phase === "loading"}
        onClick={click}
      >
        {recording ? (
          <Square />
        ) : phase === "loading" || downloading ? (
          <Loader2 className="animate-spin" />
        ) : (
          <Mic />
        )}
      </Button>
    </div>
  );
}
