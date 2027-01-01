import { expect, test } from "@playwright/test";
import {
  ACCEPTANCE,
  flush,
  grantAdmin,
  optIn,
  release,
  seedSessions,
  sql,
  watch,
  withAccounts,
} from "./analytics-support";

test.use({ viewport: { width: 390, height: 844 } });

test("fricción y posición se registran sin contenido", async ({ page }) => {
  await withAccounts(1, async (account) => {
    const sent = watch(page);
    await account.signIn(page);
    await optIn(page);
    const nav = page.locator(".spendly-nav:visible");
    await nav.locator('[data-action="nav_transactions"]').click();
    await expect(page).toHaveURL(/transactions/);
    // Impaciencia sobre la sección ya abierta: un indicio, no cinco.
    await nav
      .locator('[data-action="nav_transactions"]')
      .click({ clickCount: 7, delay: 30 });
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error("pagué 500 a Ana");
      });
    });
    // Abrir un menú responde: no es un clic muerto.
    await nav.locator('[data-action="nav_more"]').click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.waitForTimeout(2_300);
    await flush(page);
    await expect
      .poll(() =>
        sent
          .filter((e) => e.kind === "signal")
          .map((e) => [e.action, "target" in e ? e.target : undefined])
          .sort(),
      )
      .toEqual([
        ["error_script", undefined],
        ["rage_click", "nav_transactions"],
      ]);
    expect(JSON.stringify(sent)).not.toMatch(/Ana|500 a/);
    const placed = sent.find(
      (e) => e.kind === "click" && e.action === "nav_more",
    );
    expect(placed).toMatchObject({ surface: "nav", layout: "narrow" });
    await expect
      .poll(
        () =>
          sql<{ n: number }>(
            `select count(*)::int n from private.analytics_events where owner='${account.id}' and kind='click' and surface='nav' and cell_x between 0 and 19`,
          )[0].n,
      )
      .toBeGreaterThan(0);
  });
});

test("el panel muestra recorridos y solo celdas con 10 sesiones", async ({
  page,
}) => {
  await withAccounts(2, async (admin, person) => {
    const version = release();
    seedSessions(person.id, version, ACCEPTANCE);
    sql(`insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device,cell_x,cell_y,surface,layout)
      select '${person.id}',gen_random_uuid(),md5('${person.id}h'||s)::uuid,gen_random_uuid(),x,now()-interval '1 hour','/','click','other','${version}','es','mobile',x,7,'content','narrow'
      from generate_series(1,10) s cross join generate_series(3,4) x where x=3 or s<10 returning seq`);
    grantAdmin(admin.id);
    await admin.signIn(page);
    const url = `/es/admin/analytics?release=${version}`;
    await page.goto(`${url}&tab=paths`);
    const tree = page.locator("section").filter({ hasText: "Recorridos" });
    await expect(
      tree.getByText("Abre el registro", { exact: true }).first(),
    ).toBeVisible();
    await tree.getByText("Ver como tabla").click();
    await expect(
      tree.getByRole("row", {
        name: /^\/ → Abre el registro → Inicia voz 2/,
      }),
    ).toBeVisible();
    await page.goto(`${url}&tab=heatmap`);
    const map = page.getByRole("img", { name: "Columna 4, fila 8: 10 clics" });
    await expect(map).toBeVisible();
    await expect(map.locator("span")).toHaveCount(1);
    await expect(page.getByText(/^9 clics ocultos/)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  });
});
