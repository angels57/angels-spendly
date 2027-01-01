import type { EventV1 } from "./schema";
import { IDLE_MS } from "./session";

export type PathStep = Pick<
  EventV1,
  "seq" | "at" | "route" | "kind" | "action"
>;

/** sessions = suma de los hijos + ended + active + more. */
export type PathNode = {
  key: string;
  sessions: number;
  children: PathNode[];
  /** Sin actividad posterior. No prueba que la persona abandonara. */
  ended: number;
  active: number;
  /** Continúan más allá de la profundidad mostrada. */
  more: number;
};

const node = (key: string): PathNode => ({
  key,
  sessions: 0,
  children: [],
  ended: 0,
  active: 0,
  more: 0,
});

export function buildTree(
  sessions: PathStep[][],
  depth: number,
  now = Date.now(),
): PathNode {
  const root = node("");
  for (const session of sessions) {
    const steps = [...session].sort((a, b) => a.seq - b.seq);
    const keys = steps
      .map((step) => (step.kind === "page_view" ? step.route : step.action))
      .filter((key, i, all) => key !== all[i - 1]);
    if (!keys.length) continue;
    let current = root;
    current.sessions++;
    for (const key of keys.slice(0, depth)) {
      let child = current.children.find((c) => c.key === key);
      if (!child) current.children.push((child = node(key)));
      child.sessions++;
      current = child;
    }
    const last = Math.max(...steps.map((step) => Date.parse(step.at)));
    if (keys.length > depth) current.more++;
    else if (now - last < IDLE_MS) current.active++;
    else current.ended++;
  }
  sort(root);
  return root;
}

function sort(parent: PathNode) {
  parent.children.sort(
    (a, b) => b.sessions - a.sessions || a.key.localeCompare(b.key),
  );
  parent.children.forEach(sort);
}

/** El mismo árbol en filas, para la alternativa en tabla. */
export function flatten(
  parent: PathNode,
  path: string[] = [],
): { path: string[]; node: PathNode; parent: PathNode }[] {
  return parent.children.flatMap((child) => {
    const here = [...path, child.key];
    return [{ path: here, node: child, parent }, ...flatten(child, here)];
  });
}
