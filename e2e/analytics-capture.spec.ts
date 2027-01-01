import { expect, test } from "@playwright/test";
import {
  actions,
  consent,
  flush,
  optIn,
  sql,
  watch,
  withAccounts,
} from "./analytics-support";

const traces = () => ({
  keys: [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter(
    (key) => key.includes("analytics"),
  ),
});

for (const [name, viewport] of [
  ["móvil", { width: 390, height: 844 }],
  ["escritorio", { width: 1280, height: 800 }],
] as const)
  test(`${name}: nada sin permiso, clics con permiso, nada al revocar`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await withAccounts(1, async (account) => {
      const sent = watch(page);
      await account.signIn(page);
      const nav = page.locator(".spendly-nav:visible");
      await nav.locator('[data-action="nav_transactions"]').click();
      await expect(page).toHaveURL(/transactions/);
      await flush(page);
      expect(await page.evaluate(traces)).toEqual({ keys: [] });
      expect(
        await page.evaluate(async () =>
          (await indexedDB.databases()).filter((db) =>
            db.name?.includes("analytics"),
          ),
        ),
      ).toEqual([]);
      expect(sent).toEqual([]);

      await optIn(page);
      // Icono SVG dentro de un enlace: un solo clic.
      await nav.locator('[data-action="nav_home"] svg').click();
      await expect(page).toHaveURL(/\/es\/?$/);
      // Teclado y fondo.
      await nav.locator('[data-action="nav_transactions"]').focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/transactions/);
      await page.locator(".app-content").click({ position: { x: 2, y: 2 } });
      // Un diálogo se dibuja en otra parte del documento (portal).
      if (name === "móvil") {
        await nav.locator('[data-action="nav_more"]').click();
        await page
          .getByRole("dialog")
          .locator('[data-action="nav_categories"]')
          .click();
        await expect(page).toHaveURL(/categories/);
      }
      await flush(page);
      await expect
        .poll(() => actions(sent, "click"))
        .toEqual([
          "nav_home",
          "nav_transactions",
          "other",
          ...(name === "móvil" ? ["nav_more", "nav_categories"] : []),
        ]);
      expect(actions(sent, "page_view").length).toBeGreaterThanOrEqual(3);
      expect(new Set(sent.map((e) => e.sessionId)).size).toBe(1);
      await expect
        .poll(
          () =>
            sql<{ n: number }>(
              `select count(*)::int n from private.analytics_events where owner='${account.id}'`,
            )[0].n,
        )
        .toBe(new Set(sent.map((e) => e.id)).size);

      await page.goto("/es/settings");
      await flush(page);
      await consent(page).uncheck();
      await expect(consent(page)).toBeEnabled();
      await page.waitForTimeout(500);
      const before = sent.length;
      await nav.locator('[data-action="nav_home"]').click();
      await expect(page).toHaveURL(/\/es\/?$/);
      await flush(page);
      await page.waitForTimeout(1000);
      expect(sent.length).toBe(before);
      expect(
        await page.evaluate(async () =>
          (await indexedDB.databases()).filter((db) =>
            db.name?.includes("analytics"),
          ),
        ),
      ).toEqual([]);
    });
  });
