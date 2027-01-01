import { expect, it, vi } from "vitest";
import { loadReport } from "./load";

const url = "/api/analytics/report?view=summary";

it("sin conexión no hay informe, aunque antes se hubiera visto", async () => {
  const get = vi.fn(async () => Response.json({ starts: 3 }));
  expect(await loadReport(url, { get, online: true })).toEqual({
    status: "ready",
    data: { starts: 3 },
  });
  async function offlineReportAfterRevocation() {
    return (await loadReport(url, { get, online: false })).data;
  }
  expect(await offlineReportAfterRevocation()).toBeNull();
  expect(get).toHaveBeenCalledTimes(1);
});

it.each([
  [401, "denied"],
  [403, "denied"],
  [404, "denied"],
  [500, "error"],
])("con %s no conserva datos", async (status, expected) => {
  expect(
    await loadReport(url, {
      get: async () => new Response("{}", { status }),
      online: true,
    }),
  ).toEqual({ status: expected, data: null });
});

it("la petición nunca usa la caché", async () => {
  const get = vi.fn(async () => Response.json({}));
  await loadReport(url, { get, online: true });
  expect(get).toHaveBeenCalledWith(
    url,
    expect.objectContaining({ cache: "no-store" }),
  );
});
