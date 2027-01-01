import "fake-indexeddb/auto";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { a, op, loan, payment, base1000 } from "./fixtures.test-support";
import { db, enqueue, pending, pendingRows } from "./store";
import { drain, retry, nextWake } from "./sync";
import type { Operation } from "./model";

let sentIds: string[],
  receipts: Operation[],
  status: number,
  homeStatus: number;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await db.delete();
  await db.open();
  sentIds = [];
  receipts = [];
  status = homeStatus = 200;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      if (url === "/api/offline/home") {
        if (homeStatus !== 200)
          return new Response(null, { status: homeStatus });
        return Response.json({
          ...base1000,
          revision: base1000.revision + receipts.length,
          receipts,
          acknowledgedIds: receipts.map((o) => o.id),
        });
      }
      sentIds.push(body.id);
      if (status !== 200) return new Response(null, { status });
      const duplicate = receipts.some((o) => o.id === body.id);
      if (!duplicate) receipts.push(body);
      return Response.json({
        id: body.id,
        status: duplicate ? "duplicate" : "accepted",
      });
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("Sincronización recuperable", async () => {
  await enqueue(a, payment);
  await enqueue(a, loan);
  await Promise.all([drain(a), drain(a)]);
  expect(sentIds).toEqual([loan.id, payment.id]);
  expect(await pending(a)).toEqual([]);
});
it("recupera el mismo UUID tras cerrar después del commit sin respuesta", async () => {
  await enqueue(a, op);
  const original = fetch;
  let committed!: () => void;
  const commit = new Promise<void>((resolve) => {
    committed = resolve;
  });
  vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => {
    await original(...args);
    committed();
    return new Promise<Response>(() => {});
  });
  void drain(a);
  await commit;
  expect(await nextWake(a)).toBe(Date.now() + 30000);
  db.close();
  await db.open();
  vi.stubGlobal("fetch", original);
  vi.advanceTimersByTime(31000);
  await drain(a);
  expect(sentIds).toEqual([op.id, op.id]);
  expect(receipts).toEqual([op]);
  expect(await pending(a)).toEqual([]);
});
it.each([401, 403])("pausa con %s", async (code) => {
  status = code;
  await enqueue(a, op);
  await enqueue(a, loan);
  const onAuth = vi.fn();
  await drain(a, { onAuth });
  await drain(a);
  expect(onAuth).toHaveBeenCalledWith(code);
  expect(sentIds).toEqual([op.id]);
  expect(await nextWake(a)).toBe(Infinity);
});
it.each([409, 422])("aísla %s y permite reintentar", async (code) => {
  status = code;
  await enqueue(a, loan);
  await enqueue(a, payment);
  await drain(a);
  expect((await pendingRows(a)).map((r) => r.state)).toEqual([
    "review",
    "review",
  ]);
  status = 200;
  await enqueue(a, op);
  await drain(a);
  expect(sentIds).toEqual([loan.id, op.id]);
  await retry(a, loan.id);
  expect(await pending(a)).toEqual([]);
});
it.each([503, 429])("reprograma %s", async (code) => {
  status = code;
  await enqueue(a, op);
  for (const delay of [2, 5, 15, 30, 60, 60]) {
    await drain(a);
    expect(await nextWake(a)).toBe(Date.now() + delay * 1000);
    vi.advanceTimersByTime(delay * 1000);
  }
});
it("conserva la aceptación hasta conciliar", async () => {
  homeStatus = 503;
  await enqueue(a, op);
  await drain(a);
  expect((await pendingRows(a))[0].state).toBe("accepted");
  expect(await nextWake(a)).toBe(Date.now() + 2000);
  homeStatus = 200;
  await drain(a);
  expect(sentIds).toEqual([op.id]);
  expect(await pending(a)).toEqual([]);
});
it("no envía ni actualiza una sesión vencida", async () => {
  await enqueue(a, op);
  await drain(a, { guard: async () => false });
  expect(fetch).not.toHaveBeenCalled();
});

it("vuelve a consultar si otra pestaña encola durante la lectura", async () => {
  const original = fetch;
  const checked: string[][] = [];
  vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => {
    checked.push(JSON.parse(String(args[1]?.body)).ids);
    if (checked.length === 1) await enqueue(a, op);
    return original(...args);
  });
  await drain(a);
  expect(checked).toEqual([[], [op.id]]);
  expect(await pending(a)).toEqual([op]);
});

it("no guarda la instantánea si cambia la generación durante la lectura", async () => {
  let current = true;
  const original = fetch;
  vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => {
    current = false;
    return original(...args);
  });
  await drain(a, { guard: async () => current });
  expect(await db.snapshots.count()).toBe(0);
});

it("la caída de red no deja salir el abono antes de su préstamo", async () => {
  await enqueue(a, loan);
  await enqueue(a, payment);
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError("offline"));
  await drain(a);
  expect(await nextWake(a)).toBe(Date.now() + 2000);
  expect(sentIds).toEqual([]);
  vi.advanceTimersByTime(2000);
  await drain(a);
  expect(sentIds).toEqual([loan.id, payment.id]);
});

it("concilia antes de repetir un UUID aunque los envíos tarden 15 segundos", async () => {
  await enqueue(a, op);
  for (let i = 1; i <= 6; i++) {
    await enqueue(a, {
      ...op,
      id: op.id.slice(0, -2) + String(10 + i),
      createdAt: op.createdAt + i,
    });
  }
  const original = fetch;
  let slow = 0;
  vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => {
    if (
      args[0] === "/api/offline" &&
      JSON.parse(String(args[1]?.body)).id !== op.id
    ) {
      slow++;
      // Bound the failing case so the old loop terminates too.
      if (slow <= 7) vi.advanceTimersByTime(15000);
      return new Response(null, { status: 503 });
    }
    return original(...args);
  });
  await drain(a);
  expect(slow).toBe(6);
  expect(await pending(a)).toHaveLength(6);
  expect((await pending(a)).map((row) => row.id)).not.toContain(op.id);
  expect(await nextWake(a)).toBeLessThan(Date.now());
});

it("avisa una sola vez de cada operación confirmada", async () => {
  const onSynced = vi.fn();
  await enqueue(a, op);
  status = 503;
  await drain(a, { onSynced });
  expect(onSynced).not.toHaveBeenCalled();
  status = 200;
  vi.setSystemTime(Date.now() + 60000);
  await drain(a, { onSynced });
  await drain(a, { onSynced });
  expect(onSynced.mock.calls).toEqual([[op.id]]);
});
