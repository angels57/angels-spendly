import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("presupuesto quincenal móvil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { API_URL, SERVICE_ROLE_KEY } = process.env;
  if (
    !API_URL ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(API_URL) ||
    !SERVICE_ROLE_KEY
  ) {
    throw new Error(
      "Se requieren API_URL local y SERVICE_ROLE_KEY de Supabase local",
    );
  }
  const local = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (url, init) => fetch(url, { ...init, redirect: "error" }),
    },
  });
  const { admin } = local.auth;
  const ids: string[] = [];
  async function login(target: Page) {
    const email = `finance-${randomUUID()}@example.com`;
    const password = `Qa1!${randomUUID()}`;
    const { data, error } = await admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { locale: "es" },
    });
    if (error) throw error;
    ids.push(data.user.id);
    await target.goto("/es/login");
    await target.locator('[name="email"]').fill(email);
    await target.locator('[name="password"]').fill(password);
    await target.locator('button[type="submit"]').click();
    await expect(target).toHaveURL(/\/es\/?$/);
  }
  try {
    await login(page);
    await page.goto("/es/plan");
    const setup = page.getByRole("link", { name: "Configurar quincena" });
    await setup.click();
    const next = page.getByRole("button", { name: "Continuar" });
    const income = page.locator('[name="income"]');
    await income.fill("1600000");
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect
      .poll(
        async () =>
          (await next.boundingBox())!.y -
          (await income.boundingBox())!.y -
          (await income.boundingBox())!.height,
        { timeout: 1500 },
      )
      .toBeLessThanOrEqual(96);
    await page.setViewportSize({ width: 390, height: 844 });
    await next.click();
    await expect(
      page.getByRole("heading", { name: /compromisos/i }),
    ).toBeFocused();
    await page.getByRole("button", { name: "Atrás" }).click();
    await expect(income).toHaveValue("1.600.000");
    await page.getByRole("link", { name: "Cancelar" }).click();
    await expect(setup).toBeVisible();
    await setup.click();
    await expect(income).toHaveValue("");
    await income.fill("1600000");
    await next.click();
    for (const [key, value] of Object.entries({
      obligations: 380000,
      needs: 471500,
      savings: 200000,
      extra: 250000,
    })) {
      await page.locator('input[name="' + key + '"]').fill(String(value));
    }
    await next.click();
    await page.locator('[name="wants"]').fill("175000");
    const category = page.locator('input[name="categories"]').first();
    const category_id = await category.getAttribute("value");
    await category.check();
    await page.getByRole("button", { name: "Guardar plan" }).click();
    const panel = page.locator(".plan-budget:visible");
    await expect(panel.getByText("Gastos de la quincena")).toBeVisible();
    await expect(panel).toContainText("123.500");
    await expect(panel.locator("[data-group=wants]")).toContainText("175.000");
    const { data } = await local
      .from("lists")
      .select("id")
      .eq("owner_id", ids[0])
      .single();
    const { error } = await local.from("transactions").insert({
      list_id: data!.id,
      category_id,
      amount: 110000,
      created_by: ids[0],
      currency: "COP",
      occurred_on: new Date().toLocaleDateString("sv-SE", {
        timeZone: "America/Bogota",
      }),
    });
    if (error) throw error;
    await page.reload();
    await expect(panel.locator("[data-group=wants]")).toContainText("65.000");
    await expect(panel.locator(".tracking-banner strong")).toContainText(
      "110.000",
    );
    await expect(panel).toContainText("Distribución del ingreso");
    // Changing the plan group moves the spending out of wants and back.
    const setGroup = async (group: string, ok = true) => {
      await page.goto("/es/categories");
      await page.locator(`[data-category="${category_id}"]:visible`).click();
      await page.getByLabel("Grupo del plan").selectOption(group);
      await page.getByRole("button", { name: "Guardar cambios" }).click();
      if (ok) await expect(page.getByRole("dialog")).toBeHidden();
    };
    await setGroup("needs", false);
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
      "al menos una categoría de gustos",
    );
    const { data: spare } = await local
      .from("categories")
      .select("id")
      .eq("list_id", data!.id)
      .eq("kind", "expense")
      .neq("id", category_id!)
      .limit(1)
      .single();
    await local
      .from("pay_plans")
      .update({ categories: [category_id!, spare!.id] })
      .eq("list_id", data!.id);
    await setGroup("needs");
    await page.goto("/es/plan/budget");
    await expect(panel.locator("[data-group=needs]")).toContainText("110.000");
    await expect(panel.locator("[data-group=wants]")).toContainText("175.000");
    // Spending outside the plan opens at its own group in the report.
    await setGroup("none");
    await page.goto("/es/plan/budget");
    await panel.getByRole("link", { name: "Revisar gastos" }).click();
    await expect
      .poll(
        async () =>
          (await page.locator("#outside:visible").boundingBox())?.y ?? 999,
      )
      .toBeLessThan(450);
    await setGroup("wants");
    await page.goto("/es/plan/budget");
    await expect(panel.locator("[data-group=wants]")).toContainText("65.000");
    // There is one simulator, on Home.
    await expect(panel.getByText("Simular una compra")).toHaveCount(0);
    await panel.locator(".tracking-split summary").click();
    await panel.getByRole("link", { name: "Ahorro", exact: true }).click();
    await expect(page.locator('input[name="savings"]:visible')).toBeFocused();
    await page.getByRole("link", { name: "Cancelar" }).click();
    await expect(panel.locator("[data-group=wants]")).toContainText("65.000");
    await page.goto("/es");
    await expect(page.locator(".home-notice:visible")).toHaveAttribute(
      "data-advice",
      "shortfall",
    );
    await page.goto("/es/plan");
    await expect(page.locator(".plan-choices a:visible")).toHaveCount(3);
    await page.locator(".plan-choices a[href$=savings]").click();
    const pockets = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Mis bolsillos" }) })
      .last();
    const sheet = page.getByRole("dialog");
    const clickPocket = (name: string) =>
      (name === "Guardar" ? sheet : pockets)
        .getByRole("button", { name, exact: true })
        .click();
    await clickPocket("Crear bolsillo");
    await sheet.getByLabel("Nombre del bolsillo").fill("Emergencias");
    await sheet.getByLabel("Meta de ahorro").fill("1200000");
    await sheet.getByLabel("Saldo inicial").fill("1000000");
    await clickPocket("Guardar");
    await expect(pockets.getByRole("progressbar")).toHaveAttribute(
      "value",
      "100000000",
    );
    await clickPocket("Aportar");
    await sheet.getByLabel("Monto").fill("200000");
    await clickPocket("Guardar");
    await expect(pockets).toContainText("Meta alcanzada");
    await pockets.getByText("Ver cálculo").click();
    await expect(pockets).toContainText("123.500");
    await clickPocket("Retirar");
    await sheet.getByLabel("Monto").fill("1300000");
    await clickPocket("Guardar");
    await expect(sheet.getByRole("alert")).toBeVisible();
    await sheet.getByLabel("Monto").fill("50000");
    await clickPocket("Guardar");
    await expect(pockets).toContainText("173.500");
    await page.reload();
    await expect(pockets).toContainText("1.150.000");
    await page.goto("/es/plan/budget");
    await expect(panel.locator("[data-group=wants]")).toContainText("65.000");
    const check = await local
      .from("transactions")
      .select("id")
      .eq("list_id", data!.id);
    expect(check.data).toHaveLength(1);
    const ruleId = randomUUID();
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/Bogota",
    });
    const base = { list_id: data!.id, currency: "COP" };
    const past = new Date(today + "T12:00:00Z");
    past.setUTCDate(past.getUTCDate() - 29);
    const previous = await local.from("transactions").insert({
      ...base,
      category_id,
      created_by: ids[0],
      amount: 42000,
      occurred_on: past.toISOString().slice(0, 10),
    });
    if (previous.error) throw previous.error;
    await page.goto("/es/plan");
    await page.getByRole("link", { name: "Informe quincenal" }).click();
    await expect(
      page.getByRole("heading", { name: "Informe quincenal" }),
    ).toBeVisible();
    await expect(
      page.locator(".tracking-banner strong").filter({ hasText: "110.000" }),
    ).toBeVisible();
    await expect(page.getByText(/260.000/).first()).toBeVisible();
    await expect(page.getByText(/150.000/).first()).toBeVisible();
    await expect(page.locator(".tracking-banner")).toContainText(
      "Margen del presupuesto",
    );
    if (await page.locator("#report-reference").count())
      await expect(page.locator(".tracking-banner strong")).toHaveAttribute(
        "aria-describedby",
        "report-reference",
      );
    await page.screenshot({ path: "/tmp/spendly-report.png" });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const scroll = document.getElementById("app-scroll")!;
          return [
            document.documentElement.scrollWidth - window.innerWidth,
            scroll.scrollWidth - scroll.clientWidth,
          ];
        }),
      )
      .toEqual([0, 0]);
    await page.getByRole("link", { name: "Quincena anterior" }).click();
    await expect(
      page.getByRole("heading", { name: "Cierre quincenal" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Volver a hoy" }).click();
    await expect(
      page.getByRole("heading", { name: "Informe quincenal" }),
    ).toBeVisible();
    await page.goto("/es/plan");
    const rule = await local.from("recurring_transactions").insert({
      ...base,
      id: ruleId,
      created_by: ids[0],
      amount: 200000,
      start_date: today,
      next_run: "2099-12-31",
    });
    if (rule.error) throw rule.error;
    const credit = await local.from("credit_plans").insert({
      ...base,
      rule_id: ruleId,
      name: "Préstamo",
      principal: 900000,
      installment: 200000,
      tracking_from: today,
    });
    if (credit.error) throw credit.error;
    const payment = await local.from("transactions").insert({
      ...base,
      created_by: ids[0],
      amount: 200000,
      occurred_on: today,
      recurring_id: ruleId,
    });
    if (payment.error) throw payment.error;
    await page.reload();
    await page.locator(".plan-choices a[href$=credits]").click();
    const loan = page
      .locator("article")
      .filter({ has: page.getByRole("heading", { name: "Préstamo" }) })
      .last();
    await expect(loan.locator("strong")).toContainText("900.000");
    await expect(page.locator(".tracking-banner strong")).toHaveAttribute(
      "aria-describedby",
      "credit-review",
    );
    await page.locator(".tracking .spend-advice button:visible").click();
    await loan.getByLabel("Usar el saldo del extracto").check();
    await loan.getByLabel("Saldo justo después de este pago").fill("750000");
    await loan.getByRole("button", { name: "Guardar" }).click();
    await expect(loan.locator("strong")).toContainText("750.000");
    await loan.getByText("Vincular abono").click();
    await loan.getByLabel("Seleccionar gasto").selectOption({ index: 1 });
    await loan.getByRole("button", { name: "Todo a capital" }).click();
    await expect(loan.locator("strong")).toContainText("640.000");
    await page.reload();
    await expect(loan.locator("strong")).toContainText("640.000");
    // Durante la carga React deja una copia oculta fuera de la app.
    await page
      .locator("#app-scroll")
      .getByText("Historial de pagos", { exact: true })
      .click();
    await page.locator(".plan-history button").first().click();
    await expect(loan.locator("details[open]").first()).toBeVisible();
    for (const route of ["credits", "budget", "savings", ""]) {
      await page.goto("/es/plan" + (route ? "/" + route : ""));
      await expect(page.locator(".plan-page:visible")).toBeVisible();
      await page.screenshot({
        path: test.info().outputPath((route || "hub") + ".png"),
      });
    }
    await page.locator(".plan-choices a[href$=savings]").click();
    await clickPocket("Crear bolsillo");
    await sheet.getByLabel("Nombre del bolsillo").fill("Viaje");
    await clickPocket("Guardar");
    await expect(pockets.getByRole("heading", { name: "Viaje" })).toBeVisible();
    await expect(pockets.getByRole("progressbar")).toHaveCount(1);
    await pockets
      .locator("article")
      .filter({ hasText: "Emergencias" })
      .getByRole("button", { name: "Editar" })
      .click();
    await sheet.getByLabel("Nombre del bolsillo").fill("Reserva");
    await clickPocket("Guardar");
    await expect(
      pockets.getByRole("heading", { name: "Reserva" }),
    ).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator(".account-detail article:visible")).toHaveCount(
      2,
    );
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const screen of ["budget", "credits", "savings", "report"]) {
        await page.goto("/es/plan/" + screen);
        await expect(page.locator(".tracking-banner:visible")).toBeVisible();
        if (screen !== "budget")
          await expect(page.locator(".tracking .spend-advice")).toHaveCount(0);
        expect(
          await page
            .locator("#app-scroll")
            .evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBeLessThanOrEqual(1);
        await page.screenshot({
          path: test.info().outputPath(screen + width + ".png"),
        });
      }
    }
    for (const route of [
      "",
      "transactions",
      "plan",
      "plan/budget",
      "plan/credits",
      "plan/savings",
      "plan/tasks",
      "plan/report",
      "settings",
      "categories",
      "recurring",
    ]) {
      await page.goto("/es/" + route);
      const ready: Record<string, string> = {
        "": ".spend-card",
        transactions: ".ledger",
        "plan/tasks": "progress",
        "plan/report": ".period-review",
        settings: ".app-content section",
        categories: ".category-page",
        recurring: ".rules-page",
      };
      await expect(
        page.locator((ready[route] ?? ".plan-page") + ":visible").first(),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await expect(page.locator("#app-scroll")).toBeVisible();
      expect(
        await page
          .locator("#app-scroll")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
        route,
      ).toBeLessThanOrEqual(1);
      await page.screenshot({
        path: test
          .info()
          .outputPath(
            "desktop-" + (route.replace("/", "-") || "home") + ".png",
          ),
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/es/plan/budget");
    await page.getByRole("link", { name: "Editar plan" }).click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Quitar plan" }).click();
    await expect(setup).toBeVisible();
  } finally {
    for (const id of ids) {
      await local.from("lists").delete().eq("owner_id", id).throwOnError();
      const { error } = await admin.deleteUser(id);
      if (error) throw error;
    }
  }
});
