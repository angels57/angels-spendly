import { expect, test, type Page } from "@playwright/test";
import {
  actions,
  flush,
  optIn,
  sql,
  watch,
  withAccounts,
} from "./analytics-support";

test.use({ viewport: { width: 390, height: 844 } });

const count = (id: string, where = "true") =>
  sql<{ n: number }>(
    `select count(*)::int n from private.analytics_events where owner='${id}' and ${where}`,
  )[0].n;
const save = async (page: Page, text: string) => {
  await page.getByLabel("Nuevo gasto", { exact: true }).fill(text);
  await page.getByLabel("Nuevo gasto", { exact: true }).press("Enter");
  await expect(page.getByLabel("Nuevo gasto", { exact: true })).toHaveValue("");
};

test("sin conexión: gasto pendiente, luego confirmado en la misma sesión", async ({
  page,
  context,
}) => {
  await withAccounts(1, async (account) => {
    const sent = watch(page);
    await account.signIn(page);
    await optIn(page);
    await page
      .getByRole("button", { name: "Usar sin conexión en este dispositivo" })
      .click();
    await expect(page.getByText("Listo sin conexión")).toBeVisible();
    await page.goto("/es");
    await context.setOffline(true);
    await page.goto("/es");
    await save(page, "taxi secreto 18 mil");
    await flush(page);
    await page.waitForTimeout(500);
    expect(count(account.id, "action like 'save%' and kind='flow'")).toBe(0);

    await context.setOffline(false);
    await expect
      .poll(() => count(account.id, "action='save_success'"), {
        timeout: 40_000,
      })
      .toBe(1);
    const rows = sql<{ action: string; session_id: string }>(
      `select action,session_id from private.analytics_events where owner='${account.id}' and action like 'save_%' and kind='flow' order by seq`,
    );
    expect(rows.map((r) => r.action)).toEqual(["save_pending", "save_success"]);
    expect(rows[0].session_id).toBe(rows[1].session_id);
    // Ni la frase ni el valor salen del dispositivo.
    const wire = JSON.stringify(sent);
    expect(wire).not.toMatch(/taxi|secreto|18000|1800000/i);
  });
});

test("la cola de A no se envía con la sesión de B", async ({
  page,
  context,
}) => {
  await withAccounts(2, async (a, b) => {
    await a.signIn(page);
    await optIn(page);
    await page.route("**/api/analytics/events", (route) => route.abort());
    await page.locator('.spendly-nav [data-action="nav_home"]').click();
    await expect(page).toHaveURL(/\/es\/?$/);
    // El intento fallido deja la cola de A en espera.
    const attempt = page.waitForEvent("requestfailed", (request) =>
      request.url().endsWith("/api/analytics/events"),
    );
    await flush(page);
    await attempt;
    await context.clearCookies();
    await page.unroute("**/api/analytics/events");
    const sent = watch(page);
    await b.signIn(page);
    await optIn(page);
    await page.locator('.spendly-nav [data-action="nav_home"]').click();
    await flush(page);
    await expect.poll(() => count(b.id)).toBeGreaterThan(0);
    await flush(page);
    expect(actions(sent, "click")).toEqual(["nav_home"]);
    expect(
      await page.evaluate(async () =>
        (await indexedDB.databases()).map((db) => db.name),
      ),
    ).not.toContain("monai-analytics-" + a.id);
  });
});

test("el gasto se crea y sincroniza igual con analítica activa, inactiva o caída", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  await withAccounts(3, async (...accounts) => {
    const results = [];
    for (const [i, mode] of (
      ["activa", "inactiva", "caída"] as const
    ).entries()) {
      const account = accounts[i];
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: "es-CO",
      });
      const page = await context.newPage();
      const sent = watch(page);
      await account.signIn(page);
      if (mode === "inactiva") await page.goto("/es/settings");
      else await optIn(page);
      if (mode === "caída")
        await context.route("**/api/analytics/**", (route) =>
          route.fulfill({ status: 503 }),
        );
      await page
        .getByRole("button", { name: "Usar sin conexión en este dispositivo" })
        .click();
      await expect(page.getByText("Listo sin conexión")).toBeVisible();

      await page.goto("/es");
      await save(page, "pan secreto 5 mil");
      await expect(page.getByText(/5\.000/).first()).toBeVisible();
      await context.setOffline(true);
      await page.goto("/es");
      await save(page, "taxi secreto 18 mil");
      await expect(page.locator(".spend-main strong")).toContainText("23.000");
      await context.setOffline(false);

      const expenses = () =>
        sql(
          `select note,amount::text,currency,kind from public.transactions where created_by='${account.id}' order by amount`,
        );
      await expect.poll(() => expenses().length, { timeout: 40_000 }).toBe(2);
      // Al volver la red la app se recarga sola: se parte de una carga propia.
      await expect(() => page.goto("/es")).toPass();
      await flush(page);
      await page.waitForTimeout(1500);
      results.push(expenses()); // Sigue habiendo dos: nada se duplicó.

      // Nada privado en la red, en el dispositivo ni en la base.
      const stored = await page.evaluate(async () => {
        const rows: unknown[] = [];
        for (const { name } of await indexedDB.databases()) {
          if (!name?.startsWith("monai-analytics-")) continue;
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const open = indexedDB.open(name);
            open.onsuccess = () => resolve(open.result);
            open.onerror = () => reject(open.error);
          });
          rows.push(
            ...(await new Promise<unknown[]>((resolve, reject) => {
              const all = db
                .transaction("events")
                .objectStore("events")
                .getAll();
              all.onsuccess = () => resolve(all.result);
              all.onerror = () => reject(all.error);
            })),
          );
          db.close();
        }
        return rows;
      });
      const rows = sql(
        `select to_jsonb(e)-'owner'-'id'-'session_id'-'view_id' event from private.analytics_events e where owner='${account.id}'`,
      );
      expect(JSON.stringify([sent, stored, rows])).not.toMatch(
        /pan |taxi|secreto|amount|note/i,
      );
      if (mode === "inactiva")
        expect([sent, stored, rows]).toEqual([[], [], []]);
      if (mode === "caída") {
        expect(rows).toEqual([]);
        expect(stored.length).toBeGreaterThan(0);
      }
      if (mode === "activa") expect(rows.length).toBeGreaterThan(0);
      await context.close();
    }
    expect(results[0]).toHaveLength(2);
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });
});
