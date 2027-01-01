import { expect, it } from "vitest";
import { event, START } from "./fixtures.test-support";
import { buildTree, flatten, type PathNode } from "./paths";

const session = (...steps: string[]) =>
  steps.map((step, seq) =>
    step.startsWith("/")
      ? event(seq, { kind: "page_view", action: "view", route: step })
      : event(seq, { kind: "flow", action: step }),
  );
const later = START + 86_400_000;
const sample = [
  session("/", "add_open", "voice_start", "voice_success", "save_success"),
  session("/", "add_open", "voice_start", "voice_failed", "/plan", "/"),
  session("/", "add_open", "manual_start"),
];

function walk(node: PathNode, check: (node: PathNode) => void) {
  check(node);
  node.children.forEach((child) => walk(child, check));
}
const total = (node: PathNode) =>
  node.children.reduce((sum, child) => sum + child.sessions, 0) +
  node.ended +
  node.active +
  node.more;

it("agrupa por prefijo: dos de tres sesiones usan voz", () => {
  const root = buildTree(sample, 8, later);
  expect(root.sessions).toBe(3);
  const opened = root.children[0].children[0];
  expect(opened.children.map((c) => [c.key, c.sessions])).toEqual([
    ["voice_start", 2],
    ["manual_start", 1],
  ]);
});

it("cada bifurcación conserva el total, también al cortar por profundidad", () => {
  for (const depth of [1, 3, 8])
    walk(buildTree(sample, depth, later), (node) =>
      expect(total(node)).toBe(node.sessions),
    );
  expect(buildTree(sample, 1, later).children[0].more).toBe(3);
});

it("separa un final estimado de una sesión activa", () => {
  const ended = buildTree(sample, 8, later);
  const active = buildTree(sample, 8, START + 60_000);
  const count = (root: PathNode, key: "ended" | "active") => {
    let sum = 0;
    walk(root, (node) => (sum += node[key]));
    return sum;
  };
  expect([count(ended, "ended"), count(ended, "active")]).toEqual([3, 0]);
  expect([count(active, "ended"), count(active, "active")]).toEqual([0, 3]);
});

it("ordena por seq y colapsa solo los repetidos consecutivos", () => {
  const steps = session("/", "/", "/plan", "/").reverse();
  expect(flatten(buildTree([steps], 8, later)).map((r) => r.path)).toEqual([
    ["/"],
    ["/", "/plan"],
    ["/", "/plan", "/"],
  ]);
});

it("sin sesiones el árbol está vacío", () => {
  expect(buildTree([], 8, later)).toMatchObject({ sessions: 0, children: [] });
  expect(buildTree([[]], 8, later).sessions).toBe(0);
});
