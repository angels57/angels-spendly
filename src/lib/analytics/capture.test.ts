import { afterEach, expect, it } from "vitest";
import { captureClick, installCapture, setSink, track } from "./capture";

// Nodos mínimos: etiqueta y atributos, que es lo único que lee la captura.
type Attrs = Record<string, string>;
const node = (tag: string, attrs: Attrs = {}) => ({
  matches: (selector: string) =>
    selector
      .split(",")
      .some((part) =>
        part.startsWith("[")
          ? part.slice(1, part.indexOf("]")) in attrs
          : part === tag,
      ),
  getAttribute: (name: string) => attrs[name] ?? null,
});
const click = (...path: object[]) =>
  ({ composedPath: () => [...path, {}] }) as unknown as MouseEvent;

const cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).forEach((fn) => fn()));

it("un icono dentro de un botón y un montaje doble dan un solo clic", () => {
  const target = new EventTarget();
  const seen: string[] = [];
  for (let i = 0; i < 2; i++)
    cleanup.push(installCapture(target, (found) => seen.push(found.action)));
  const event = new Event("click");
  event.composedPath = () =>
    [
      node("path"),
      node("svg"),
      node("button", { "data-action": "add_open" }),
      node("main"),
    ] as unknown as EventTarget[];
  target.dispatchEvent(event);
  expect(seen).toEqual(["add_open"]);
});

it("al desmontar deja de escuchar", () => {
  const target = new EventTarget();
  const seen: unknown[] = [];
  installCapture(target, (found) => seen.push(found))();
  target.dispatchEvent(new Event("click"));
  expect(seen).toEqual([]);
});

it("un clic desconocido se cuenta sin copiar nada", () => {
  expect(captureClick(click(node("div")))?.action).toBe("other");
  expect(
    captureClick(click(node("button", { "data-action": "pagar 500" })))?.action,
  ).toBe("other");
});

it.each([
  ["campo", [node("input")]],
  ["selector de datos", [node("option"), node("select")]],
  ["texto editable", [node("b"), node("div", { contenteditable: "" })]],
  [
    "zona privada, aunque el botón tenga código",
    [
      node("button", { "data-action": "add_open" }),
      node("section", { "data-private": "" }),
    ],
  ],
])("descarta %s", (_, path) => {
  expect(captureClick(click(...path))).toBeNull();
});

it("sin destino no guarda nada, y un destino roto no afecta a la app", () => {
  const seen: unknown[] = [];
  track("flow", "save_success");
  const restore = setSink({
    send: (fields) => seen.push(fields),
    session: () => "s",
  });
  expect(seen).toEqual([]);
  track("flow", "save_success");
  expect(seen).toEqual([{ kind: "flow", action: "save_success" }]);
  restore();
  cleanup.push(
    setSink({
      send() {
        throw new Error("x");
      },
      session: () => "s",
    }),
  );
  expect(() => track("flow", "save_success")).not.toThrow();
});
