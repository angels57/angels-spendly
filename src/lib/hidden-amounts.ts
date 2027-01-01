"use client";
import { useSyncExternalStore } from "react";
import { HIDE_AMOUNTS } from "./hide-cookie";

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const read = () => document.cookie.split("; ").includes(HIDE_AMOUNTS + "=1");

/** Shared by the Home cards. The cookie lets the server render them hidden. */
export function useHiddenAmounts(initial: boolean) {
  const hidden = useSyncExternalStore(subscribe, read, () => initial);
  const setHidden = (value: boolean) => {
    document.cookie = `${HIDE_AMOUNTS}=${value ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
    listeners.forEach((fn) => fn());
  };
  return [hidden, setHidden] as const;
}
