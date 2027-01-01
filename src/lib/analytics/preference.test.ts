import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { uuid } from "./fixtures.test-support";
import {
  parsePreference,
  preferenceBody,
  rawPreference,
  savePreference,
} from "./preference";

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
  vi.stubGlobal("window", { dispatchEvent: () => true });
});
afterEach(() => void vi.unstubAllGlobals());

it("lo decidido sin conexión se confirma después con el contrato de la ruta", async () => {
  const owner = uuid(1);
  data.set(
    "monai:analytics:" + owner,
    JSON.stringify({
      device: uuid(2),
      version: 1,
      enabled: true,
      personalization: true,
    }),
  );
  const stored = () => parsePreference(rawPreference(owner))!;
  vi.stubGlobal("fetch", async () => {
    throw new TypeError("offline");
  });
  expect(
    await savePreference(owner, { enabled: false, personalization: false }),
  ).toBe(false);
  expect(stored()).toMatchObject({ enabled: false, unsynced: true });

  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const body = preferenceBody.safeParse(JSON.parse(String(init.body)));
    if (!body.success) return new Response(null, { status: 400 });
    const { enabled, personalization } = body.data;
    return Response.json({ enabled, personalization, version: 2 });
  });
  expect(await savePreference(owner, stored())).toBe(true);
  expect(stored()).toEqual({
    device: uuid(2),
    version: 2,
    enabled: false,
    personalization: false,
  });
});
