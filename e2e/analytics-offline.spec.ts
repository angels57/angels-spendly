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

test("si la analítica falla el gasto se guarda igual", async ({ page }) => {
  await withAccounts(1, async (account) => {
    await account.signIn(page);
    await optIn(page);
    await page.route("**/api/analytics/**", (route) =>
      route.fulfill({ status: 503 }),
    );
    await page.goto("/es");
    await save(page, "pan 5 mil");
    await expect(page.getByText(/5\.000/).first()).toBeVisible();
  });
});
