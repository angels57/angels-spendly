import "fake-indexeddb/auto";
import { liveQuery } from "dexie";
import { saveDraft } from "./submit";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { a, b, op, friday, base1000 } from "./fixtures.test-support";
import { db, enqueue, pending, pendingRows } from "./store";
import {
  activate,
  forget,
  prepareSignOut,
  lock,
  readSession,
  readAccess,
  pendingCurrency,
  readSavedHome,
  verifySession,
} from "./session";
import { drain } from "./sync";

beforeEach(async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  await db.delete();
  await db.open();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(base1000)),
  );
});
afterEach(() => vi.unstubAllGlobals());

it("Privacidad y cierre de sesión", async () => {
  await enqueue(a, op);
  await expect(forget(a, false)).rejects.toThrow();
  await lock();
  expect(await pending(a)).toHaveLength(1);
});
it("invalida ambas pestañas y descarta una respuesta tardía", async () => {
  await activate(a);
  const first = await readSession(a),
    second = await readSession(a);
  await enqueue(a, op);
  vi.mocked(fetch).mockImplementationOnce(async () => {
    await forget(a, true);
    return Response.json({ id: op.id, status: "accepted" });
  });
  await drain(a, first!.hooks);
  await verifySession(b, 10);
  expect(await readSession()).toBeNull();
  expect(await db.snapshots.count()).toBe(0);
  expect(await pending(a)).toHaveLength(0);
  await drain(a, second!.hooks);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("bloquea con 401 y recupera la cola solo para A", async () => {
  await activate(a);
  await enqueue(a, op);
  const old = await readSession(a);
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 401 }));
  await drain(a, old!.hooks);
  expect(await readSession()).toBeNull();
  await enqueue(a, friday);
  await db.outbox.update([a.userId, a.listId, friday.id], {
    state: "accepted",
    nextAt: Infinity,
  });
  await verifySession(b, 10);
  expect(await readSession()).toBeNull();
  await drain(a, old!.hooks);
  expect(fetch).toHaveBeenCalledTimes(2);
  await verifySession(a, 20);
  expect(await old!.hooks.guard()).toBe(false);
  expect(await readSession(a)).toBeTruthy();
  expect(await pendingRows(a)).toMatchObject([
    { state: "pending" },
    { state: "accepted", nextAt: 0 },
  ]);
});
it("no restaura una activación invalidada", async () => {
  vi.mocked(fetch).mockImplementationOnce(async () => {
    await lock();
    return Response.json(base1000);
  });
  await expect(activate(a)).rejects.toThrow();
  expect(await readSession()).toBeNull();
  expect(await db.snapshots.count()).toBe(0);
});
it("bloquea A al entrar B y rechaza un 403 tardío de A", async () => {
  await activate(a);
  const first = await readSession(a);
  await enqueue(a, op);
  await verifySession(b, 10);
  expect(await readSession(a)).toBeNull();
  await drain(a, first!.hooks);
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.mocked(fetch).mockResolvedValueOnce(
    Response.json({ ...base1000, scope: b }),
  );
  await activate(b);
  await first!.hooks.onAuth(403);
  expect(await readSession(b)).toBeTruthy();
  expect(await pending(b)).toHaveLength(0);
  expect(await pending(a)).toHaveLength(1);
});
it("repite la instantánea con todos los UUID si cambia la cola", async () => {
  await enqueue(a, op);
  await db.outbox.update([a.userId, a.listId, op.id], { state: "review" });
  vi.mocked(fetch).mockImplementationOnce(async () => {
    await enqueue(a, friday);
    return Response.json(base1000);
  });
  await activate(a);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(
    JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body)).ids,
  ).toEqual([op.id, friday.id]);
});
it("permite salir sin IndexedDB solo sin activación previa", async () => {
  await db.close();
  await expect(prepareSignOut(a, false)).resolves.toBeUndefined();
  await db.open();
  await activate(a);
  await enqueue(a, op);
  db.close();
  await expect(prepareSignOut(a, true)).rejects.toMatchObject({
    name: "DatabaseClosedError",
  });
  await db.open();
  expect(await pending(a)).toHaveLength(1);
  await prepareSignOut(a, true);
  db.close();
  await expect(prepareSignOut(a, false)).resolves.toBeUndefined();
});
it("la pestaña de A no borra pendientes ni sale cuando B entra sin activar", async () => {
  await activate(a);
  await enqueue(a, op);
  await verifySession(b, 10);
  await expect(forget(a, true)).rejects.toThrow("session_changed");
  await expect(prepareSignOut(a, true)).rejects.toThrow("session_changed");
  expect(await pending(a)).toHaveLength(1);
});

it("omite IndexedDB en equipos sin la marca de activación", async () => {
  db.close();
  expect(await readSession()).toBeNull();
  expect(await readSession(a)).toBeNull();
  await verifySession(a, 20);
  expect(db.isOpen()).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

it("mantiene la ruta normal cuando el navegador bloquea localStorage", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new DOMException("blocked", "SecurityError");
    },
  });
  db.close();
  expect(await readSession(a)).toBeNull();
  await verifySession(a, 20);
  expect(fetch).not.toHaveBeenCalled();
});

it("actualiza la vista local al registrar un gasto y un préstamo sin conexión", async () => {
  await activate(a);
  const session = (await readSession(a))!;
  vi.mocked(fetch).mockRejectedValue(new TypeError("Offline"));
  const updates: number[] = [];
  const subscription = liveQuery(() => readSavedHome(session)).subscribe(
    (value) => updates.push(value?.rows.length ?? -1),
  );
  try {
    await vi.waitFor(() => expect(updates).toEqual([0]));
    expect(await saveDraft(session, op)).toBe(true);
    expect(await saveDraft(session, friday)).toBe(true);
    await vi.waitFor(() => expect(updates.at(-1)).toBe(2));
    await vi.waitFor(async () =>
      expect((await pendingRows(a)).map((row) => row.attempts)).toEqual([1, 1]),
    );
    await lock();
    await vi.waitFor(() => expect(updates.at(-1)).toBe(-1));
    expect(updates.slice(0, -1)).not.toContain(-1);
  } finally {
    subscription.unsubscribe();
  }
});

it("distingue desactivar, bloquear y cerrar sesión en otra pestaña", async () => {
  await activate(a);
  await forget(a, false);
  expect(await readAccess(a)).toBeNull();
  await activate(a);
  await lock();
  expect(await readAccess(a)).toBe("locked");
  await verifySession(a, 20);
  await prepareSignOut(a, false);
  expect(await readAccess(a)).toBe("locked");
});

it("recupera una pausa interrumpida antes de invalidar la sesión", async () => {
  await activate(a);
  await enqueue(a, op);
  const session = (await readSession(a))!;
  await db.outbox.update([a.userId, a.listId, op.id], {
    state: "auth",
    leaseUntil: Infinity,
  });
  await verifySession(a, 20);
  expect(await session.hooks.guard()).toBe(false);
  expect(await pendingRows(a)).toMatchObject([
    { state: "pending", leaseUntil: 0 },
  ]);
});

it("conserva la moneda de la cola aunque cambie en otro dispositivo", async () => {
  await activate(a);
  await enqueue(a, op);
  const usd = { ...a, currency: "USD" as const };
  await verifySession(usd, 10);
  expect(await pendingCurrency(usd)).toBe("COP");
  expect(await pendingCurrency(b)).toBeNull();
  vi.mocked(fetch).mockResolvedValueOnce(
    Response.json({ ...base1000, scope: usd }),
  );
  await expect(activate(usd)).rejects.toThrow("pending_currency");
  await verifySession(a, 20);
  expect(await readSession(a)).toBeTruthy();
  expect(await pending(a)).toEqual([op]);
});

it("una activación fallida no cambia el control ni desbloquea A", async () => {
  await activate(a);
  await lock();
  const before = await db.control.get("session");
  vi.mocked(fetch).mockImplementationOnce(async () => {
    expect(await db.control.get("session")).toEqual(before);
    return new Response(null, { status: 401 });
  });
  await expect(activate(a)).rejects.toThrow();
  expect(await db.control.get("session")).toEqual(before);
  expect(await readAccess(a)).toBe("locked");
});

it("A obsoleta no sustituye a B al activar o verificar", async () => {
  await activate(a);
  vi.mocked(fetch).mockResolvedValueOnce(
    Response.json({ ...base1000, scope: b, verifiedAt: 20 }),
  );
  await activate(b);
  const current = await readSession(b);
  vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 403 }));
  await expect(activate(a)).rejects.toThrow();
  await verifySession(a, 10);
  expect(await current!.hooks.guard()).toBe(true);
  expect(await readAccess(a)).toBe("locked");
});

it("permite alta nueva tras cierre explícito", async () => {
  await prepareSignOut(a, true);
  await activate(a);
  expect(await readSession(a)).toBeTruthy();
});

it("la identidad confirmada de B bloquea A aun si falla la recuperación de B", async () => {
  vi.mocked(fetch).mockResolvedValueOnce(
    Response.json({ ...base1000, scope: b }),
  );
  await activate(b);
  await activate(a);
  const current = await readSession(a);
  vi.mocked(fetch).mockImplementationOnce(async () => {
    expect(await readSession()).toBeNull();
    return new Response(null, { status: 503 });
  });
  await expect(verifySession(b, 20)).rejects.toThrow("offline_home");
  expect(await current!.hooks.guard()).toBe(false);
  expect(await readSession()).toBeNull();
  await verifySession(a, 10);
  expect(await readAccess(a)).toBe("locked");
  expect(await readSession()).toBeNull();
});

it("recuerda la última verificación de B sin activar ni cambiar su generación", async () => {
  await activate(a);
  await verifySession(b, 10);
  const before = await db.control.get("session");
  await verifySession(b, 30);
  await verifySession(a, 20);
  expect(await readAccess(a)).toBe("locked");
  expect(await readAccess(b)).toBeNull();
  expect(await db.control.get("session")).toEqual({
    ...before,
    value: { ...(before!.value as object), verifiedAt: 30 },
  });
});
