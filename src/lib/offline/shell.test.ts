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
