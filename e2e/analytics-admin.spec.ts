import { expect, test, type Page } from "@playwright/test";
import {
  ACCEPTANCE,
  grantAdmin,
  release,
  seedSessions,
  sql,
  withAccounts,
} from "./analytics-support";

test.use({ viewport: { width: 360, height: 780 } });

const tile = (page: Page, label: string) =>
  page
    .locator("dl > div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("dd")
    .first();

test("el panel muestra las cifras de aceptación en ES y EN", async ({
  page,
}) => {
  await withAccounts(2, async (admin, person) => {
    const version = release();
    seedSessions(person.id, version, ACCEPTANCE);
    await admin.signIn(page);
    // Sin rol, la dirección directa no existe y la API tampoco.
    await page.goto("/es/admin/analytics");
    await expect(page.getByRole("heading", { name: "Analítica" })).toHaveCount(
      0,
    );
    expect(
      await page.evaluate(
        async () => (await fetch("/api/analytics/report?view=summary")).status,
      ),
    ).toBe(404);

    grantAdmin(admin.id);
    await page.goto("/es/settings");
    await page.getByRole("link", { name: "Ver analítica" }).click();
    for (const [lang, labels] of [
      [
        "es",
        ["Abren y guardan", "Pendientes", /Fallos de voz: 3, en 1 sesión/],
      ],
      ["en", ["Open and save", "Pending", /Voice failures: 3, in 1 session/]],
    ] as const) {
      await page.goto(`/${lang}/admin/analytics?release=${version}`);
      await expect(tile(page, labels[0])).toHaveText(/^66[.,]7/);
      await expect(tile(page, labels[1])).toHaveText("1");
      await expect(page.getByText(labels[2])).toBeVisible();
      const row = page.getByRole("row").filter({ hasText: version });
      await expect(row.getByRole("cell").nth(0)).toHaveText("3");
      await expect(row.getByRole("cell").nth(1)).toHaveText("2");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(360);
    }
    await page.goto(`/es/admin/analytics?tab=sessions&release=${version}`);
    await page.getByRole("button", { name: /3 fallos de voz/ }).click();
    await expect(page.getByText("Fallo de voz", { exact: true })).toHaveCount(
      3,
    );
    await expect(page.locator("body")).not.toContainText(person.id);
  });
});

test("ni el historial ni el modo avión conservan el informe", async ({
  page,
  context,
}) => {
  await withAccounts(2, async (admin, person) => {
    const version = release();
    seedSessions(person.id, version, ACCEPTANCE);
    grantAdmin(admin.id);
    await admin.signIn(page);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    const url = `/es/admin/analytics?release=${version}`;
    await page.goto(url);
    await expect(tile(page, "Pendientes")).toHaveText("1");
    const html = await (await page.request.get(url)).text();
    expect(html).not.toContain("voiceFailures");

    await context.setOffline(true);
    await expect(
      page.getByText("Los informes se ocultan sin conexión."),
    ).toBeVisible();
    await expect(tile(page, "Pendientes")).toHaveCount(0);
    await page.reload().catch(() => {});
    await expect(tile(page, "Pendientes")).toHaveCount(0);
    await context.setOffline(false);
    expect(
      await page
        .evaluate(async () => {
          const keys = await caches.keys();
          const urls = await Promise.all(
            keys.map(async (key) =>
              (await (await caches.open(key)).keys()).map((r) => r.url),
            ),
          );
          return urls.flat().filter((u) => /admin|analytics\/report/.test(u));
        })
        .catch(() => []),
    ).toEqual([]);

    await page.goto(url);
    await expect(tile(page, "Pendientes")).toHaveText("1");
    await page.locator('.spendly-nav [data-action="nav_home"]').click();
    await expect(page).toHaveURL(/\/es\/?$/);
    sql(
      `delete from private.analytics_admins where user_id='${admin.id}' returning user_id`,
    );
    await page.goBack();
    await expect(
      page.getByText("No tienes acceso a este informe."),
    ).toBeVisible();
    await expect(tile(page, "Pendientes")).toHaveCount(0);
  });
});
