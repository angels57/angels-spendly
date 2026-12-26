"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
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

export function QuickDock({ children }: { children: ReactNode }) {
  const target = useContext(DockTarget);
  return target
    ? createPortal(<div className="quick-dock">{children}</div>, target)
    : null;
}
