import { expect, test } from "vitest";
import { cacheable } from "../../../scripts/offline-shell.mjs";
test("Arranque en frío", () => {
  expect(cacheable("/api/offline/home")).toBe(false);
  expect(cacheable("/es/offline")).toBe(true);
  expect(cacheable("/es")).toBe(false);
});

test("recursos estáticos locales y del adaptador de despliegue", () => {
  for (const prefix of ["/_next/static/", "/_next/static/immutable/"]) {
    expect(cacheable(prefix + "chunks/app-1.js")).toBe(true);
    expect(cacheable(prefix + "chunks/app-1.css")).toBe(true);
    expect(cacheable(prefix + "media/font.woff2")).toBe(true);
    expect(cacheable(prefix + "chunks/app-1.js.map")).toBe(false);
  }
  expect(cacheable("/api/offline")).toBe(false);
  expect(cacheable("/es/offline?_rsc=1")).toBe(false);
});

test("permite código del piloto y excluye modelos de la precarga", () => {
  expect(cacheable("/tinyasr/capture.js")).toBe(true);
  expect(cacheable("/tinyasr/worker.js")).toBe(true);
  expect(cacheable("/tinyasr/en-es-it-pt.tzf.gz")).toBe(false);
  expect(cacheable("/tinyasr/tinyasr.wasm")).toBe(false);
  expect(cacheable("/_next/static/css/app-1.css")).toBe(true);
  expect(
    cacheable("/_next/static/chunks/app/%5Blang%5D/offline/page-1.js"),
  ).toBe(true);
});
