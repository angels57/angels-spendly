"use client";

import { useSyncExternalStore } from "react";

// Preferencia "IA en el dispositivo": por dispositivo (no por cuenta),
// porque depende del celular y de cuánto quiere descargar el usuario.
// El dictado local está disponible hasta que se desactive.

const KEY = "spendly:on-device-ai";
const listeners = new Set<() => void>();

function read() {
  try {
    const value = localStorage.getItem(KEY);
    return value !== "0";
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Otra pestaña cambió el ajuste.
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === TINY_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function setOnDeviceAIEnabled(enabled: boolean) {
  try {
    localStorage.setItem(KEY, enabled ? "1" : "0");
  } catch {
    // Sin almacenamiento el ajuste dura hasta recargar.
  }
  listeners.forEach((listener) => listener());
}

/** En el servidor siempre es false: la IA solo se activa tras hidratar. */
export function useOnDeviceAIEnabled() {
  return useSyncExternalStore(subscribe, read, () => false);
}

const TINY_KEY = "monai:tinyasr-es";
function readTiny() {
  try {
    return localStorage.getItem(TINY_KEY) !== "0";
  } catch {
    return false;
  }
}
export function setTinyEnabled(value: boolean) {
  localStorage.setItem(TINY_KEY, value ? "1" : "0");
  listeners.forEach((fn) => fn());
}
export function useTinyEnabled() {
  return useSyncExternalStore(subscribe, readTiny, () => false);
}
export function tinySupported() {
  return (
    process.env.NEXT_PUBLIC_TINYASR_PILOT !== "0" &&
    typeof AudioWorkletNode !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof DecompressionStream !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    WebAssembly.validate(
      new Uint8Array([
        0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10,
        1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
      ]),
    )
  );
}
