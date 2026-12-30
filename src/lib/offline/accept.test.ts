import { expect, it, vi } from "vitest";
import { a, friday, op } from "./fixtures.test-support";
import { accept } from "./accept";

import { POST } from "@/app/api/offline/route";
const { rpc, getUser, after } = vi.hoisted(() => ({
  rpc: vi.fn(),
  getUser: vi.fn(),
  after: vi.fn(),
}));
vi.mock("next/server", () => ({ after }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ rpc, auth: { getUser } }),
}));
vi.mock("@/lib/push/budget", () => ({ sendBudgetAlert: vi.fn() }));

it("Recepción idempotente y fecha original", async () => {
  rpc
    .mockResolvedValueOnce({ data: "accepted" })
    .mockResolvedValueOnce({ data: "duplicate" });
  expect((await accept(a.userId, friday)).status).toBe("accepted");
  expect((await accept(a.userId, friday)).status).toBe("duplicate");
  expect(rpc).toHaveBeenCalledWith("offline_accept", { p_op: friday });
});

it("rechaza antes de escribir un importe fraccionario o vencimiento anterior", async () => {
  rpc.mockClear();
  expect(
    (
      await accept(a.userId, {
        ...op,
        input: { ...op.input, amountCents: 1.1 },
      })
    ).status,
  ).toBe("invalid");
  expect(
    (
      await accept(a.userId, {
        ...friday,
        input: { ...friday.input, due: "2026-12-31" },
      })
    ).status,
  ).toBe("invalid");
  expect(rpc).not.toHaveBeenCalled();
});

it("distingue sesión, ámbito, conflicto, datos inválidos y fallo temporal", async () => {
  const post = async (body: unknown, origin = "https://monai.test") =>
    (
      await POST(
        new Request("https://monai.test/api/offline", {
          method: "POST",
          headers: { origin },
          body: JSON.stringify(body),
        }),
      )
    ).status;
  expect(await post(op, "https://other.test")).toBe(403);
  getUser
    .mockResolvedValueOnce({ data: { user: null } })
    .mockResolvedValue({ data: { user: { id: a.userId } } });
  expect(await post(op)).toBe(401);
  expect(await post(null)).toBe(422);
  expect(await post({ ...op, scope: { ...a, userId: friday.id } })).toBe(403);
  rpc
    .mockResolvedValueOnce({ data: "forbidden" })
    .mockResolvedValueOnce({ data: "conflict" })
    .mockResolvedValueOnce({ error: new Error() });
  expect(await post(op)).toBe(403);
  expect(await post(op)).toBe(409);
  expect(await post(op)).toBe(503);
});

it("solo programa una alerta en la primera inserción", async () => {
  const expense = { ...op, input: { ...op.input, categoryId: friday.id } };
  rpc
    .mockResolvedValueOnce({ data: "accepted" })
    .mockResolvedValueOnce({ data: "duplicate" });
  await accept(a.userId, expense);
  await accept(a.userId, expense);
  expect(after).toHaveBeenCalledTimes(1);
});
