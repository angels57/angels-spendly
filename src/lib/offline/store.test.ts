import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { db, enqueue, pending } from "./store";
import { a, b, op, loan, payment } from "./fixtures.test-support";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

it("Cola persistente", async () => {
  await enqueue(a, op);
  db.close();
  expect(await pending(a)).toEqual([op]);
  expect(await pending(b)).toEqual([]);
  expect(await pending({ ...a, listId: b.listId })).toEqual([]);
  expect(await pending({ ...a, userId: b.userId })).toEqual([]);
});

it("rejects a different scope or currency", async () => {
  await expect(enqueue(b, op)).rejects.toThrow();
  await expect(enqueue({ ...a, currency: "USD" }, op)).rejects.toThrow();
  expect(await pending(a)).toEqual([]);
});

it("deduplicates concurrent writes and rejects changed content", async () => {
  await Promise.all([enqueue(a, op), enqueue(a, op)]);
  await expect(enqueue(a, { ...op, createdAt: 0 })).rejects.toThrow();
  expect(await pending(a)).toEqual([op]);
});

it("returns loan operations in capture order", async () => {
  await enqueue(a, payment);
  await enqueue(a, loan);
  expect(await pending(a)).toEqual([loan, payment]);
});

it("propagates a quota failure before acknowledging the draft", async () => {
  const acknowledge = vi.fn();
  const add = vi
    .spyOn(db.outbox, "add")
    .mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
  try {
    await expect(enqueue(a, op).then(acknowledge)).rejects.toMatchObject({
      name: "QuotaExceededError",
    });
    expect(acknowledge).not.toHaveBeenCalled();
    expect(await pending(a)).toEqual([]);
  } finally {
    add.mockRestore();
  }
});
