"use client";

import {
  useSyncExternalStore,
  useLayoutEffect,
  useRef,
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

// El formulario mantiene el contexto optimista del listado, pero su altura
// real reserva espacio en el layout incluso cuando la vista previa se expande.
const DockTarget = createContext<HTMLDivElement | null>(null);

export function DockProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  return (
    <DockTarget.Provider value={target}>
      {children}
      <div ref={setTarget} className="dock-target" />
    </DockTarget.Provider>
  );
}

export function QuickDock({
  children,
  inline,
}: {
  children: ReactNode;
  inline?: boolean;
}) {
  const target = useContext(DockTarget);
  const slot = useRef<HTMLDivElement>(null);
  const [host] = useState(() =>
    typeof document === "undefined" ? null : document.createElement("div"),
  );
  const restoreFocus = useRef<(() => void) | null>(null);
  // Conserva el borrador al rotar el dispositivo.
  useLayoutEffect(() => {
    const parent = inline ? slot.current : target;
    if (!parent || !host) return;
    parent.appendChild(host);
    restoreFocus.current?.();
    restoreFocus.current = null;
    return () => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && host.contains(active)) {
        const range =
          active instanceof HTMLInputElement
            ? [active.selectionStart, active.selectionEnd]
            : null;
        restoreFocus.current = () => {
          active.focus({ preventScroll: true });
          if (
            active instanceof HTMLInputElement &&
            range &&
            range[0] !== null &&
            range[1] !== null
          ) {
            active.setSelectionRange(range[0], range[1]);
          }
        };
      }
      host.remove();
    };
  }, [host, inline, target]);
  return (
    <>
      <div ref={slot} className="inline-dock empty:hidden" />
      {host &&
        target &&
        createPortal(
          <div className="quick-dock" data-surface="dock">
            {children}
          </div>,
          host,
        )}
    </>
  );
}

const query = "(min-width: 701px)";
function subscribe(callback: () => void) {
  const media = matchMedia(query);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
export function useWide() {
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => false,
  );
}
