import { expect, it, vi } from "vitest";
import { event, uuid } from "./fixtures.test-support";
import { ingest, type IngestDeps } from "./ingest";

const url = "https://monai.test/api/analytics/events";
const device = `${uuid(9)}:1`;
function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      origin: "https://monai.test",
      "x-analytics-device": device,
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
// La tabla en miniatura: una fila por identificador, como la real.
function store() {
  const rows = new Set<string>();
  const deps: IngestDeps = {
    signedIn: async () => true,
    write: async (_device, version, events) => {
      if (version !== 1) return null;
      events.forEach((e) => rows.add(e.id));
      return events.map((e) => e.id);
    },
  };
  return { rows, deps };
}

it("un reenvío no duplica filas y se vuelve a confirmar", async () => {
  const { rows, deps } = store();
  let acks = 0;
  for (let i = 0; i < 2; i++) {
    const response = await ingest(post({ events: [event(1)] }), deps);
    expect(response.status).toBe(200);
    acks += (await response.json()).acked.length;
  }
  expect({ rows: rows.size, acks }).toEqual({ rows: 1, acks: 2 });
});

it.each([
  ["origen ajeno", { origin: "https://otro.test" }, {}, 403],
  ["sin sesión", {}, { signedIn: async () => false }, 401],
  ["preferencia revocada", { "x-analytics-device": `${uuid(9)}:2` }, {}, 403],
  ["sin dispositivo", { "x-analytics-device": "" }, {}, 403],
  [
    "base de datos caída",
    {},
    {
      write: async () => {
        throw new Error("db");
      },
    },
    503,
  ],
])("rechaza %s", async (_, headers, change, status) => {
  const { rows, deps } = store();
  const response = await ingest(
    post({ events: [event(1)] }, headers as Record<string, string>),
    { ...deps, ...change },
  );
  expect(response.status).toBe(status);
  expect(rows.size).toBe(0);
});

it("rechaza cuerpos inválidos o enormes sin escribir", async () => {
  const { deps } = store();
  const write = vi.fn(deps.write);
  const send = (body: unknown) => ingest(post(body), { ...deps, write });
  expect((await send("{")).status).toBe(400);
  expect((await send({ events: [{ ...event(1), note: "x" }] })).status).toBe(
    400,
  );
  expect((await send("ñ".repeat(33 * 1024))).status).toBe(413);
  expect(write).not.toHaveBeenCalled();
});
