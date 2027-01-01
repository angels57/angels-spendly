import { SURFACES, type Layout, type Surface } from "./catalog";

export const COLUMNS = 20;
export const ROWS = 40;

type Point = { x: number; y: number; width: number; height: number };

export function cell({ x, y, width, height }: Point): [number, number] {
  const index = (value: number, size: number, cells: number) =>
    Math.min(cells - 1, Math.max(0, Math.floor((value / size) * cells)));
  return [index(x, width, COLUMNS), index(y, height, ROWS)];
}

export type Place = {
  surface: Surface;
  layout: Layout;
  cellX: number;
  cellY: number;
};

export type Viewport = {
  /** La mayor altura vista con este ancho. */
  innerHeight: number;
  /** Bastante menor con el teclado abierto. */
  visibleHeight: number;
  scale: number;
  wide: boolean;
};

/** En Android la página se encoge con el teclado: se compara con su máximo. */
export function createTallest() {
  const heights = new Map<number, number>();
  return (width: number, height: number) => {
    const tallest = Math.max(heights.get(width) ?? 0, height);
    heights.set(width, tallest);
    return tallest;
  };
}

function surfaceOf(element: Element): Surface | null {
  if (element.getAttribute("id") === "app-scroll") return "content";
  if (element.getAttribute("role") === "dialog") return "dialog";
  const name = element.getAttribute("data-surface");
  return SURFACES.find((surface) => surface === name) ?? null;
}

/** Celda del clic en su superficie. Null si la posición no es fiable. */
export function locate(
  event: MouseEvent,
  path: Element[],
  view: Viewport,
): Place | null {
  // detail 0: teclado o lector de pantalla, sin coordenadas.
  if (!event.detail || view.scale !== 1) return null;
  if (view.innerHeight - view.visibleHeight > 150) return null;
  const index = path.findIndex((element) => surfaceOf(element));
  if (index < 0) return null;
  // Una lista desplazada dentro de la superficie mueve el destino.
  if (path.slice(0, index).some((e) => e.scrollTop || e.scrollLeft))
    return null;
  const element = path[index];
  const surface = surfaceOf(element)!;
  const rect = element.getBoundingClientRect();
  const content = surface === "content";
  const width = content ? element.scrollWidth : rect.width;
  const height = content ? element.scrollHeight : rect.height;
  if (!width || !height) return null;
  const [cellX, cellY] = cell({
    x: event.clientX - rect.left + (content ? element.scrollLeft : 0),
    y: event.clientY - rect.top + (content ? element.scrollTop : 0),
    width,
    height,
  });
  return { surface, layout: view.wide ? "wide" : "narrow", cellX, cellY };
}
