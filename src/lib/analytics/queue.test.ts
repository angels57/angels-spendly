import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, expect, it } from "vitest";
import { event, uuid } from "./fixtures.test-support";
import { openQueue, purgeOthers, purgeQueue } from "./queue";

const opened: { owner: string; close: () => void }[] = [];
afterEach(async () => {
  for (const { owner, close } of opened.splice(0)) {
    close();
    await purgeQueue(owner);
  }
});

type Reply = number | "down" | "lost";
function setup(owner = uuid(1), replies: Reply[] = [], version = 1) {
  const sent: string[][] = [];
  const clock = { now: 1_000_000 };
  const queue = openQueue(
    { owner, device: uuid(9), version },
    {
      now: () => clock.now,
      send: async (_url, init) => {
        const ids = JSON.parse(String(init?.body)).events.map(
          (e: { id: string }) => e.id,
        );
        const reply = replies.shift() ?? 200;
        if (reply === "down") throw new TypeError("network");
        sent.push(ids);
        // "lost": el servidor escribió, pero la respuesta no llegó.
        if (reply === "lost") throw new TypeError("network");
        return reply === 200
          ? Response.json({ acked: ids })
          : new Response(null, { status: reply });
      },
    },
  );
  opened.push({ owner, close: queue.close });
  return { queue, sent, clock };
}

it("los eventos de A no salen ni quedan en disco al entrar B", async () => {
  const a = setup(uuid(1), ["down"]);
  await a.queue.enqueue(event(1));
  await a.queue.flush();
  a.queue.close();
  const b = setup(uuid(2));
  await purgeOthers(uuid(2));
  await b.queue.flush();
  expect(b.sent).toEqual([]);
  expect(
    (await Dexie.getDatabaseNames()).filter((name) => name.includes(uuid(1))),
  ).toEqual([]);
});

it("sin red no se pierde nada", async () => {
  const { queue, sent } = setup(uuid(1), ["down"]);
  for (let i = 0; i < 19; i++) await queue.enqueue(event(i));
  await queue.flush();
  expect(await queue.size()).toBe(19);
  expect(sent).toEqual([]);
});

it("al llegar a 20 envía sin esperar al temporizador", async () => {
  const { queue, sent } = setup();
  for (let i = 0; i < 20; i++) await queue.enqueue(event(i));
  await queue.flush();
  expect(sent).toEqual([Array.from({ length: 20 }, (_, i) => event(i).id)]);
  expect(await queue.size()).toBe(0);
});

it("si la respuesta se pierde reenvía los mismos identificadores", async () => {
  const { queue, sent, clock } = setup(uuid(1), ["lost"]);
  await queue.enqueue(event(1));
  await queue.flush();
  clock.now += 300_000;
  await queue.flush();
  expect(sent).toEqual([[event(1).id], [event(1).id]]);
  expect(await queue.size()).toBe(0);
});

it.each([429, 500, 503])("espera cada vez más ante %s", async (status) => {
  const { queue, sent, clock } = setup(uuid(1), Array(20).fill(status));
  await queue.enqueue(event(1));
  const waits: number[] = [];
  for (let i = 0; i < 9; i++) {
    await queue.flush();
    await queue.flush(); // dentro de la espera no insiste
    expect(sent).toHaveLength(i + 1);
    waits.push(queue.nextAt() - clock.now);
    clock.now = queue.nextAt();
  }
  expect(waits[1]).toBeGreaterThan(waits[0]);
  expect(Math.max(...waits)).toBe(300_000);
});

it("descarta un lote inválido y continúa", async () => {
  const { queue, sent } = setup(uuid(1), [400]);
  await queue.enqueue(event(1));
  await queue.flush();
  expect(await queue.size()).toBe(0);
  await queue.enqueue(event(2));
  await queue.flush();
  expect(sent).toHaveLength(2);
});

it.each([401, 403])("se detiene ante %s", async (status) => {
  const { queue, sent, clock } = setup(uuid(1), [status]);
  await queue.enqueue(event(1));
  await queue.flush();
  clock.now += 3_600_000;
  await queue.flush();
  expect(sent).toHaveLength(1);
});

it("conserva como máximo 1.000 eventos y 24 h", async () => {
  const { queue, sent, clock } = setup(uuid(1), Array(60).fill("down"));
  for (let i = 0; i < 1003; i++) await queue.enqueue(event(i));
  expect(await queue.size()).toBe(1000);
  clock.now += 24 * 3_600_000 + 1;
  await queue.flush();
  expect(await queue.size()).toBe(0);
  expect(sent).toEqual([]);
});

it("revocar borra la cola y la versión anterior no se envía", async () => {
  const first = setup(uuid(1), ["down"]);
  await first.queue.enqueue(event(1));
  first.queue.close();
  await purgeQueue(uuid(1));
  await first.queue.enqueue(event(2));
  expect(await Dexie.exists("monai-analytics-" + uuid(1))).toBe(false);

  // Un cierre brusco pudo dejar filas de otra versión.
  const old = setup(uuid(3), ["down"], 1);
  await old.queue.enqueue(event(3));
  old.queue.close();
  const next = setup(uuid(3), [], 3);
  await next.queue.flush();
  expect(next.sent).toEqual([]);
});

it("sin espacio en disco no lanza errores a la app", async () => {
  const { queue } = setup();
  queue.close();
  await expect(queue.enqueue(event(1))).resolves.toBeUndefined();
  await expect(queue.flush()).resolves.toBeUndefined();
});
