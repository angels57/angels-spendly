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

// Las reglas son globales: estas pruebas no pueden cruzarse.
test.describe.configure({ mode: "serial" });
test.use({
  viewport: { width: 390, height: 844 },
  serviceWorkers: "block",
  // Sin límite, un clic imposible agota la prueba y se salta la limpieza.
  actionTimeout: 15_000,
});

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

      // Sin recuerdo de la anterior: se acepta y solo lleva al campo de texto.
      await page.evaluate(() =>
        sessionStorage.removeItem("monai:analytics-history"),
      );
      // Al volver a la app también se piden reglas: se descarta esa respuesta.
      await page.goto("about:blank");
      const again = page.waitForResponse("**/api/analytics/rules");
      await page.goto("/es");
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

test("experimento: A no ve nada, B recibe la sugerencia, ambos cuentan", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const id = "qa_" + randomUUID().slice(0, 8);
  const [{ rules_on: wasOn }] = sql<{ rules_on: boolean }>(
    "select rules_on from private.analytics_settings",
  );
  const rule = {
    when: { action: "voice_failed", count: 3, minutes: 10, reset: [] },
    then: "suggest_manual",
    priority: 1,
    cooldownMinutes: 0,
  };
  try {
    await withAccounts(3, async (admin, ...people) => {
      grantAdmin(admin.id);
      sql(
        `with r as (insert into private.analytics_rules(id,draft,version) values('${id}','${JSON.stringify(rule)}',1) returning id,draft) insert into private.analytics_rule_versions select id,1,draft from r returning rule`,
      );
      sql("update private.analytics_settings set rules_on=true returning one");
      const office = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      await admin.signIn(office);
      for (const tab of ["insights", "rules", "experiments"]) {
        await office.goto(`/es/admin/analytics?tab=${tab}`);
        await expect(office.locator("section").first()).toBeVisible();
        expect(
          await office.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(390);
      }
      await office.getByLabel("Regla").selectOption({ label: `${id} v1` });
      await expect(
        office.getByText("Cuentas necesarias por grupo: 388.").first(),
      ).toBeVisible();
      await office.getByRole("button", { name: "Empezar" }).click();
      const trial = office
        .locator("section")
        .filter({ has: office.getByRole("heading", { name: `${id} v1` }) });
      await expect(trial.getByText("En marcha")).toBeVisible();

      for (const [i, person] of people.entries()) {
        const variant = i ? "B" : "A";
        // El sorteo ya se prueba en SQL: aquí interesa cada grupo.
        sql(
          `insert into private.analytics_assignments select id,'${person.id}','${variant}' from private.analytics_experiments where rule='${id}' returning owner`,
        );
        const context = await browser.newContext({
          viewport: { width: 390, height: 844 },
          serviceWorkers: "block",
        });
        const page = await context.newPage();
        await breakVoice(page);
        const sent = watch(page);
        await person.signIn(page);
        await optIn(page);
        const loaded = page.waitForResponse("**/api/analytics/rules");
        await page
          .getByRole("checkbox", { name: "Sugerencias de ayuda" })
          .check();
        await loaded;
        await page.locator('.spendly-nav [data-action="nav_home"]').click();
        await expect(page).toHaveURL(/\/es\/?$/);
        await failVoice(page, sent, 2);
        expect(actions(sent, "experiment")).toEqual([]);
        await failVoice(page, sent, 1);
        await expect
          .poll(async () => {
            await flush(page);
            return actions(sent, "experiment");
          })
          .toEqual(["exposure"]);
        await expect(page.getByText("¿Prefieres escribirlo?")).toHaveCount(i);
        expect(actions(sent, "suggestion")).toEqual(
          i ? ["suggestion_shown"] : [],
        );
        // Lo enviado se cancela si la ventana se cierra antes de la respuesta.
        await expect
          .poll(
            () =>
              sql(
                `select action from private.analytics_events where owner='${person.id}' and action='exposure'`,
              ).length,
          )
          .toBe(1);
        await context.close();
      }
      await office.reload();
      for (const group of ["A · sin cambios", "B · sugerencia"])
        await expect(
          trial.getByRole("row", { name: `${group} 1` }),
        ).toBeVisible();
      await expect(trial.getByText("Guardan")).toHaveCount(0);
      await trial.getByRole("button", { name: "Detener" }).click();
      await expect(trial.getByText("Detenido · por una persona")).toBeVisible();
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
