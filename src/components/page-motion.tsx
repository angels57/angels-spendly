import { ViewTransition, type ReactNode } from "react";

// Movimiento entre páginas (los tiempos están en globals.css). Un enlace
// dice su dirección con `transitionTypes`: GO entra un nivel o avanza en el
// tiempo, BACK vuelve. Sin dirección (barra de navegación), solo se funde.
export const GO = ["go"];
export const BACK = ["back"];

const byDirection = { go: "page-go", back: "page-back", default: "page-fade" };

/** El contenido de una página. Con `key`, también anima los cambios dentro
 * de la misma ruta (otro mes, otra vista). */
export function PageMotion({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={byDirection} exit={byDirection} default="none">
      {children}
    </ViewTransition>
  );
}

/** La tarjeta violeta es la misma en toda la app: al cambiar de página viaja
 * hasta su nuevo sitio. Solo puede haber una por pantalla. */
export function VioletCard({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      name="violet-card"
      share={{
        go: "violet-card page-dir-go",
        back: "violet-card page-dir-back",
        default: "violet-card",
      }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

/** Una fila que sale de la lista; las demás ocupan su sitio. */
export function RowMotion({ children }: { children: ReactNode }) {
  return (
    <ViewTransition exit="row-out" update="row-move" default="none">
      {children}
    </ViewTransition>
  );
}
