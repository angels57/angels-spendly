import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  actions,
  breakVoice,
  failVoice,
  flush,
  grantAdmin,
  optIn,
  sql,
  watch,
  withAccounts,
} from "./analytics-support";

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });

test("regla publicada: sugiere, respeta el cierre y se revierte", async ({
  browser,
  page,
}) => {
  test.setTimeout(180_000);
  const id = "qa_" + randomUUID().slice(0, 8);
  const active = () =>
    sql<{ active: number | null }>(
      `select active from private.analytics_rules where id='${id}'`,
    )[0]?.active;
  const [{ rules_on: wasOn }] = sql<{ rules_on: boolean }>(
    "select rules_on from private.analytics_settings",
  );
  try {
    await withAccounts(2, async (admin, person) => {
      grantAdmin(admin.id);
      const office = await browser.newPage();
      await admin.signIn(office);
      await office.goto("/es/admin/analytics?tab=rules");
      await office.getByText("Crear un borrador").click();
      await office.getByLabel("Identificador").fill(id);
      await office.getByRole("button", { name: "Simular" }).last().click();
      await expect(
        office.getByText(/^Se habría mostrado en \d+ de \d+/),
      ).toBeVisible();
      expect(active()).toBeUndefined();
      await office
        .getByRole("button", { name: "Guardar borrador" })
        .last()
        .click();
      const card = office
        .locator("section")
        .filter({ has: office.getByRole("heading", { name: id }) });
      await expect(card.getByText("Sin versión activa")).toBeVisible();
      await card.getByRole("button", { name: "Publicar" }).click();
      await expect(card.getByText("Versión 1 activa")).toBeVisible();
      // Muestra lo que el servidor confirmó, no lo que se pulsó.
      const enabled = office.getByLabel("Aplicar las reglas publicadas");
      if (!wasOn) await enabled.click();
      await expect(enabled).toBeChecked();
      await expect
        .poll(
          () =>
            sql("select rules_on from private.analytics_settings")[0].rules_on,
        )
        .toBe(true);
      expect(
        await office.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(1280);

      await breakVoice(page);
      const sent = watch(page);
      await person.signIn(page);
      // Sin el permiso de datos de uso no se puede pedir el otro.
      await page.goto("/es/settings");
      const wants = page.getByRole("checkbox", {
        name: "Sugerencias de ayuda",
      });
      await expect(wants).toBeDisabled();
      await optIn(page);
      const suggestion = page.getByText("¿Prefieres escribirlo?");
      const home = async () => {
        await page.locator('.spendly-nav [data-action="nav_home"]').click();
        await expect(page).toHaveURL(/\/es\/?$/);
      };
      await home();
      await failVoice(page, sent, 3);
      await expect(suggestion).toHaveCount(0);

      await page.goto("/es/settings");
      const loaded = page.waitForResponse("**/api/analytics/rules");
      await wants.check();
      await loaded;
      await expect(wants).toBeEnabled();
      await home();
      await failVoice(page, sent, 3);
      await expect(suggestion).toBeVisible();
      const entry = page.getByLabel("Nuevo gasto", { exact: true });
      await entry.fill("taxi 18 mil");
      await page.getByRole("button", { name: "Cerrar sugerencia" }).click();
      await expect(suggestion).toHaveCount(0);
      await expect(entry).toHaveValue("taxi 18 mil");
      await entry.fill("");
      await failVoice(page, sent, 3);
      await expect(suggestion).toHaveCount(0);
      await flush(page);
      await expect
        .poll(() => actions(sent, "suggestion"))
        .toEqual(["suggestion_shown", "suggestion_dismissed"]);
      expect(sent.find((e) => e.kind === "suggestion")).toMatchObject({
        rule: id,
        ruleVersion: 1,
      });

      // Otra sesión: se acepta y solo lleva al campo de texto.
      await page.evaluate(() => {
        sessionStorage.removeItem("monai:analytics-session");
        sessionStorage.removeItem("monai:analytics-history");
      });
      const again = page.waitForResponse("**/api/analytics/rules");
      await page.reload();
      await again;
      await failVoice(page, sent, 3);
      await page.getByRole("button", { name: "Continuar escribiendo" }).click();
      await expect(entry).toBeFocused();
      await expect(entry).toHaveValue("");
      await expect(suggestion).toHaveCount(0);

      // Revertir: apagar la versión activa.
      await card.getByRole("button", { name: "Apagar" }).click();
      await expect(card.getByText("Sin versión activa")).toBeVisible();
      expect(active()).toBeNull();
      expect(
        await page.evaluate(
          async (rule) =>
            (await (await fetch("/api/analytics/rules")).json()).some(
              (r: { id: string }) => r.id === rule,
            ),
          id,
        ),
      ).toBe(false);
      await office.close();
    });
  } finally {
    sql(`delete from private.analytics_rules where id='${id}' returning id`);
    sql(
      `delete from private.analytics_rule_audit where rule='${id}' returning id`,
    );
    sql(
      `update private.analytics_settings set rules_on=${wasOn} returning one`,
    );
  }
});
