"use client";

import { report } from "@/lib/analytics/journey";
import { DictationLog } from "@/lib/ai/dictation";
import { TinyVoice } from "./tiny-voice";
import { useTinyEnabled, tinySupported } from "@/lib/ai/preference";
import { selectSpeech } from "@/lib/ai/tinyasr";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { speechModel } from "@/lib/ai/models";
import { useOnDeviceAIEnabled } from "@/lib/ai/preference";
import { cleanTranscript } from "@/lib/ai/transcript";
import { useModelState, useOnDeviceSupport } from "@/lib/ai/use-on-device-ai";
import { useLocale, useT } from "@/i18n/provider";

// Un gasto se dicta en pocos segundos; más que esto es casi siempre un
// micrófono olvidado.
const MAX_SECONDS = 15;

const noopSubscribe = () => () => {};
const canRecord = () =>
  typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices;

export type VoiceProps = {
  owner: string;
  draft: string;
  /** Empieza un dictado. */
  onStart: () => void;
  onLive: (value: string | null) => void;
  onText: (text: string, id: string) => void;
};
export function VoiceButton(props: VoiceProps) {
  const { onLive } = props;
  const opted = useTinyEnabled();
  const locale = useLocale();
  const support = useOnDeviceSupport();
  const enabled = useOnDeviceAIEnabled();
  useEffect(() => () => onLive(null), [onLive, enabled, opted, locale]);
  if (!enabled || support === "checking" || support === "unsupported")
    return null;
  if (selectSpeech(locale, tinySupported(), opted) === "tinyasr")
    return <TinyVoice {...props} />;
  return <WhisperButton {...props} />;
}
function WhisperButton({ onStart, onText, onLive, owner }: VoiceProps) {
  const t = useT();
  // Whisper transcribe en el idioma de la interfaz.
  const locale = useLocale();
  const recordable = useSyncExternalStore(
    noopSubscribe,
    canRecord,
    () => false,
  );
  const model = useModelState(speechModel);
  const [phase, setPhase] = useState<"idle" | "recording" | "transcribing">(
    "idle",
  );
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const pending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
      clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );
  if (!recordable) return null;
  async function start(signal: AbortSignal, attempt: string) {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (!signal.aborted) {
        report({ attempt, type: "unheard" });
        toast.error(t.voice.noMic, { description: t.voice.noMicHint });
      }
      return;
    }
    if (signal.aborted) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    const log = new DictationLog(owner, "Whisper", locale);
    const chunks: Blob[] = [];
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream);
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      throw error;
    }
    rec.ondataavailable = (event) => chunks.push(event.data);
    rec.onstop = async () => {
      clearTimeout(timer.current);
      stream.getTracks().forEach((track) => track.stop());
      if (signal.aborted) return;
      log.mark("stop");
      log.attach(new Blob(chunks, { type: rec.mimeType }));
      onLive(t.voice.transcribing);
      setPhase("transcribing");
      try {
        const stt = await speechModel.get();
        const audio = new Blob(chunks, { type: rec.mimeType });
        const { text } = await stt.transcribe(audio, { language: locale });
        if (signal.aborted) return;
        const cleaned = cleanTranscript(text, locale);
        await log.save(text).catch(() => toast.error(t.voice.logs.failed));
        if (signal.aborted) return;
        report({ attempt, type: cleaned ? "heard" : "unheard" });
        if (cleaned) onText(cleaned, log.id);
        else toast(t.voice.nothingHeard, { description: t.voice.tryAgain });
      } catch {
        report({ attempt, type: "unheard" });
        await log
          .save("", "transcription")
          .catch(() => toast.error(t.voice.logs.failed));
        toast.error(t.voice.transcribeFailed, {
          description: t.offline.typeInstead,
        });
      } finally {
        if (!signal.aborted) onLive(null);
        pending.current = null;
        setPhase("idle");
      }
    };
    recorder.current = rec;
    try {
      rec.start();
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      throw error;
    }
    log.mark("recording");
    onLive(t.voice.logs.whisper);
    setPhase("recording");
    timer.current = setTimeout(() => rec.stop(), MAX_SECONDS * 1000);
  }

  async function click() {
    if (phase === "recording") {
      recorder.current?.stop();
      return;
    }
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const attempt = crypto.randomUUID();
    onStart();
    report({ attempt, type: "listen" });
    try {
      await speechModel.get();
      if (!controller.signal.aborted) await start(controller.signal, attempt);
    } catch {
      if (!controller.signal.aborted) {
        report({ attempt, type: "unheard" });
        toast.error(t.voice.loadFailed, {
          description: navigator.onLine
            ? t.voice.checkConnection
            : t.offline.typeInstead,
        });
      }
    } finally {
      if (recorder.current?.state !== "recording") pending.current = null;
    }
  }

  const loading = model.status === "loading";
  const busy = loading || phase === "transcribing";
  const label =
    phase === "recording"
      ? t.voice.stop
      : loading
        ? t.voice.downloading(model.progress ?? 0)
        : phase === "transcribing"
          ? t.voice.transcribing
          : t.voice.dictate;

  return (
    <Button
      type="button"
      size="icon"
      variant={phase === "recording" ? "destructive" : "ghost"}
      aria-label={label}
      title={loading ? undefined : label}
      data-action="voice_toggle"
      onClick={click}
      disabled={busy}
      className="relative size-11 shrink-0 rounded-2xl"
    >
      {busy ? (
        <Loader2 className="animate-spin" />
      ) : phase === "recording" ? (
        <Square className="fill-current" />
      ) : (
        <Mic />
      )}
      {loading && model.progress !== null && (
        <span className="absolute -bottom-1 text-xs font-bold">
          {model.progress}%
        </span>
      )}
    </Button>
  );
}
