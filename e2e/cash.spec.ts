import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("saldo acumulado en Inicio sin reservas ni ingresos futuros", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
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
    const help = page.getByRole("button", { name: "Guía", exact: true });
    await help.click();
    await expect(page.getByRole("dialog")).toContainText(
      "¿Cómo va mi presupuesto?",
    );
    await page.getByRole("button", { name: "Cerrar guía" }).click();
    await page.goto("/es/plan");
    await page.getByRole("link", { name: "Tareas de mi quincena" }).click();
    await expect(
      page.getByText("Configura tu plan para empezar"),
    ).toBeVisible();
    const list = await local
      .from("lists")
      .select("id")
      .eq("owner_id", ids[0])
      .single();
    const category = await local
      .from("categories")
      .select("id")
      .eq("list_id", list.data!.id)
      .eq("kind", "expense")
      .limit(1)
      .single();
    const { error } = await local.from("pay_plans").insert({
      list_id: list.data!.id,
      currency: "COP",
      income: 160000000,
      obligations: 38000000,
      needs: 47150000,
      wants: 17500000,
      savings: 20000000,
      extra: 25000000,
      categories: [category.data!.id],
      first_day: 15,
      second_day: 31,
    });
    if (error) throw error;

    const today = await page.evaluate(() =>
      new Date().toLocaleDateString("sv-SE"),
    );
    const rules = await local.from("recurring_transactions").insert(
      [1043000, 480000].map((amount, i) => ({
        list_id: list.data!.id,
        created_by: ids[0],
        amount,
        note: i ? "Bicicleta" : "Última cuota",
        currency: "COP",
        kind: "expense",
        start_date: today,
        next_run: today,
        credit_reminder: true,
      })),
    );
    if (rules.error) throw rules.error;
    const income = await local.from("transactions").insert(
      [
        { amount: 1923000, currency: "COP", occurred_on: "2020-01-01" },
        { amount: 20, currency: "USD", occurred_on: today },
        { amount: 50000, currency: "COP", occurred_on: "2099-01-01" },
      ].map((row) => ({
        ...row,
        list_id: list.data!.id,
        created_by: ids[0],
        kind: "income",
      })),
    );
    if (income.error) throw income.error;
    await page.goto("/es");
    await expect(
      page.getByRole("button", { name: "Ingresar saldos" }),
    ).toHaveCount(0);
    const hero = page
      .locator("section")
      .filter({ hasText: "Gastos del mes" })
      .first();
    // The row opens one sum; the balance is its first line.
    const trigger = hero.locator(".balance-trigger");
    const detail = page.getByRole("dialog");
    const balance = async (text: string) => {
      await trigger.click();
      await expect(detail.locator("dd").first()).toContainText(text);
      await page.keyboard.press("Escape");
      await expect(detail).toBeHidden();
    };
    await balance("1.923.000");
    await page.reload();
    // Pending savings lower what is left, never the balance itself.
    await balance("1.923.000");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBe(0);
    const tx = await local.from("transactions").insert({
      list_id: list.data!.id,
      created_by: ids[0],
      amount: 10000,
      currency: "COP",
      kind: "expense",
      occurred_on: await page.evaluate(() =>
        new Date().toLocaleDateString("sv-SE"),
      ),
    });
    if (tx.error) throw tx.error;
    await page.reload();
    await expect(hero.locator(".spend-main > strong")).toContainText("10.000");
    await balance("1.913.000");
    const check = await local.from("cash_checks").insert({
      user_id: ids[0],
      list_id: list.data!.id,
      currency: "COP",
      confirmed_on: today,
      daviplata: 5547022,
      nequi: 0,
      cash: 0,
      baseline: 0,
    });
    if (check.error) throw check.error;
    await page.reload();
    await balance("45.470");
    const assistant = page.locator(".home-notice:visible");
    await expect(assistant).toHaveAttribute("data-advice", "shortfall");
    await trigger.click();
    for (const label of [
      "Cómo se calcula",
      "55.470",
      "Pagos previstos",
      "Ahorro pendiente",
      "Te falta hasta cobrar",
    ])
      await expect(detail).toContainText(label);
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "Ocultar cifras de esta tarjeta" })
      .click();
    await expect(hero).not.toContainText("10.000");
    // The warning stays, without its figures.
    await expect(assistant).toContainText("••••••");
    await page
      .getByRole("button", { name: "Mostrar cifras de esta tarjeta" })
      .click();
    await expect(hero).toContainText("10.000");
    await page.getByRole("button", { name: "Más", exact: true }).click();
    await page.getByRole("button", { name: "Categorías", exact: true }).click();
    await expect(page).toHaveURL(/categories$/);
    await local
      .from("transactions")
      .insert(
        [
          { kind: "income", amount: 3321507 },
          { kind: "expense", amount: 3219240 },
        ].map((row) => ({
          ...row,
          list_id: list.data!.id,
          created_by: ids[0],
          currency: "COP",
          occurred_on: today,
        })),
      )
      .throwOnError();
    await page.goto("/es");
    await expect(hero).toBeVisible();
    await expect(hero.locator(".spend-main > strong")).toContainText(
      "3.229.240",
    );
    await expect(hero).toContainText(/Te (queda|falta) hasta cobrar/);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "/private/tmp/spendly-check-home.png" });

    const draft = page.locator(".quick-dock input:visible");
    await draft.fill("Café 5000");
    await page.setViewportSize({ width: 834, height: 1112 });
    await expect(page.locator(".inline-dock input:visible")).toHaveValue(
      "Café 5000",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".dock-target input:visible")).toHaveValue(
      "Café 5000",
    );
    // Use a funded scenario with two comparable weeks for the assistant.
    const listId = list.data!.id;
    await local
      .from("categories")
      .update({ name: "Cafetería", report_group: null })
      .eq("id", category.data!.id)
      .throwOnError();
    await local
      .from("transactions")
      .update({ amount: 1596547 })
      .eq("list_id", listId)
      .eq("amount", 3321507)
      .throwOnError();
    await local
      .from("transactions")
      .update({ amount: 85000, category_id: category.data!.id })
      .eq("list_id", listId)
      .eq("amount", 3219240)
      .throwOnError();
    await local
      .from("recurring_transactions")
      .update({ amount: 280000 })
      .eq("list_id", listId)
      .eq("amount", 1043000)
      .throwOnError();
    await local
      .from("transactions")
      .insert({
        list_id: listId,
        created_by: ids[0],
        kind: "expense",
        currency: "COP",
        category_id: category.data!.id,
        amount: 62000,
        occurred_on: new Date(Date.parse(today) - 7 * 86400000)
          .toISOString()
          .slice(0, 10),
      })
      .throwOnError();
    for (const [width, height] of [
      [390, 844],
      [834, 1112],
      [1440, 960],
    ]) {
      await page.setViewportSize({ width, height });
      for (const route of [
        "",
        "/transactions",
        "/categories",
        "/recurring",
        "/settings",
        "/plan",
        "/plan/tasks",
        "/plan/report",
        "/plan/budget",
        "/plan/credits",
        "/plan/savings",
        "/plan/edit",
      ]) {
        await page.goto("/es" + route);
        const scroll = page.locator("#app-scroll:visible");
        await expect(scroll.locator(".app-content")).not.toBeEmpty();
        if (!route) {
          await expect(hero).toBeVisible();
          await expect(page.locator(".home-notice:visible")).toBeVisible();
          await trigger.click();
          await page
            .getByRole("button", { name: "Simular una compra" })
            .click();
          const dialog = page.getByRole("dialog", {
            name: "Proyección y simulador",
          });
          await expect(dialog.getByText("Últimos 7 días")).toBeVisible();
          await expect(
            dialog.getByText("Límite diario orientativo"),
          ).toBeVisible();
          await expect(
            dialog.getByText("Cambios de gasto por categoría"),
          ).toBeVisible();
          await expect(dialog.getByText(/23.000/).first()).toBeVisible();
          await page.screenshot({
            path: test.info().outputPath("overview" + width + ".png"),
          });
          await dialog
            .getByLabel("Simular una compra")
            .fill("¿Puedo gastar $100.000?");
          const result = dialog.locator("section strong").first();
          const projected = await result.innerText();
          await expect(dialog.getByRole("status").first()).toBeVisible();
          await expect(dialog.getByText("Saldo inmediato")).toBeHidden();
          await dialog.getByText("Cómo se calcula").click();
          await expect(
            dialog.getByText("Saldo al cierre con la compra"),
          ).toBeVisible();
          await dialog.getByText("Cómo se calcula").click();
          await expect(dialog.getByText("Comparar escenarios")).toBeVisible();
          await dialog.evaluate((el) => (el.scrollTop = 0));
          expect(
            await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
          ).toBeLessThanOrEqual(1);
          await page.screenshot({
            path: test.info().outputPath("assistant" + width + ".png"),
          });
          await dialog.getByRole("button", { name: "Hasta el cobro" }).click();
          const optional = dialog.getByLabel("Compra opcional");
          await expect(result).toHaveText(projected);
          await expect(optional).toHaveValue("¿Puedo gastar $100.000?");
          await expect(
            dialog.getByText("Bicicleta", { exact: true }),
          ).toBeVisible();
          await expect(
            dialog.getByText("Si esperas al próximo sueldo"),
          ).toBeVisible();
          await dialog.evaluate((el) => (el.scrollTop = 0));
          expect(
            await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
          ).toBeLessThanOrEqual(1);
          await page.screenshot({
            path: test.info().outputPath("plan" + width + ".png"),
          });
          await optional.fill("600000");
          await expect(
            dialog.getByText(/Primer faltante estimado/),
          ).toBeVisible();
          await dialog.getByText("Lo que quedaría cada día").click();
          await optional.blur();
          await dialog.evaluate((el) => (el.scrollTop = 0));
          await page.screenshot({
            path: test.info().outputPath("risk" + width + ".png"),
          });
          await dialog.getByRole("button", { name: "Quitar compra" }).click();
          await expect(optional).toHaveValue("");
          await dialog.getByRole("button", { name: "Resumen" }).click();
          await dialog.getByLabel("Simular una compra").fill("2000000");
          await expect(dialog.getByText(/Incluso pausando/)).toBeVisible();
          await expect(
            dialog.getByText("Con esta compra faltaría dinero al cierre."),
          ).toHaveCount(1);
          await dialog.getByText("Cómo se calcula").click();
          await expect(
            dialog.getByText("Ahorro pendiente", { exact: true }),
          ).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(dialog).toBeHidden();
          await page.keyboard.press("Escape");
          await expect(detail).toBeHidden();
          await expect(
            page.locator(".home-feed .quick-dock:visible"),
          ).toHaveCount(width > 700 ? 1 : 0);
          await expect(
            page.locator(".spendly-nav a:visible,.more-trigger:visible"),
          ).toHaveCount(width > 700 ? 6 : 4);
          if (width === 1440)
            expect(
              (await page.locator(".home-layout").boundingBox())!.width,
            ).toBeGreaterThan(900);
          await page.mouse.click(2, 2);
          await page.screenshot({
            path: test.info().outputPath("inicio-" + width + ".png"),
          });
        }
        expect
          .soft(
            await scroll.evaluate((el) =>
              Math.max(
                el.scrollWidth - el.clientWidth,
                document.documentElement.scrollWidth - innerWidth,
              ),
            ),
            route + " " + width,
          )
          .toBe(0);
      }
    }
  } finally {
    for (const id of ids) await admin.deleteUser(id);
  }
});
