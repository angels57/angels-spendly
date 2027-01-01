import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("guía y tareas de la quincena", async ({ page }) => {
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
    await page.reload();
    // Durante la carga React deja una copia oculta fuera de la app.
    const app = page.locator("#app-scroll");
    const salaryTask =
      '.v4-check input[aria-label="Registrar el sueldo de la quincena"]';
    const first = app.locator(salaryTask);
    const show = async () => {
      await expect(first).toHaveCount(1);
      await first.evaluate((el) => {
        const d = el.closest("details");
        if (d) d.open = true;
      });
    };
    await expect(page.locator(".v4-check input")).toHaveCount(13);
    await expect(page.locator(".v4-check input:visible")).toHaveCount(3);
    await show();
    await first.check();
    await expect(first).toBeEnabled();
    await page.waitForTimeout(400);
    await page.reload();
    await show();
    await expect(first).toBeChecked();
    await expect(
      page.getByRole("strong").filter({ hasText: "1 de 13" }),
    ).toBeVisible();
    await page.screenshot({ path: "/private/tmp/spendly-guide-test.png" });
    await first.uncheck();
    await expect(first).toBeEnabled();
    await page.waitForTimeout(400);
    await page.reload();
    await expect(first).not.toBeChecked();
    const salary = await local
      .from("categories")
      .select("id")
      .eq("list_id", list.data!.id)
      .eq("name", "Sueldo")
      .single();
    if (salary.error) throw salary.error;
    const bonus = await local
      .from("categories")
      .insert({
        list_id: list.data!.id,
        name: "Primas y bonificaciones",
        kind: "income",
        emoji: "🎁",
        color: "#d4f5c8",
      })
      .select("id")
      .single();
    if (bonus.error) throw bonus.error;
    const tx = await local
      .from("transactions")
      .insert({
        list_id: list.data!.id,
        created_by: ids[0],
        amount: 1600000,
        category_id: bonus.data.id,
        currency: "COP",
        kind: "income",
        occurred_on: await page.evaluate(() =>
          new Date().toLocaleDateString("sv-SE"),
        ),
      })
      .select("id")
      .single();
    if (tx.error) throw tx.error;
    await page.reload();
    await expect(first).not.toBeChecked();
    const update = await local
      .from("transactions")
      .update({ category_id: salary.data.id })
      .eq("id", tx.data.id);
    if (update.error) throw update.error;
    await page.reload();
    await show();
    await expect(first).toBeChecked();
    await expect(first).toBeDisabled();
    await expect(
      app
        .locator(".v4-row")
        .filter({ has: page.locator(salaryTask) })
        .getByText("Completada automáticamente"),
    ).toBeVisible();
    await local.from("transactions").delete().eq("id", tx.data.id);
    await page.reload();
    await expect(first).not.toBeChecked();
    for (const path of [
      "transactions",
      "categories",
      "plan",
      "plan/budget",
      "plan/credits",
      "plan/savings",
      "plan/edit",
      "recurring",
      "settings",
      "plan/report",
      "plan/tasks",
    ]) {
      await page.goto("/es/" + path);
      await help.click({ timeout: 10000 });
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBe(0);
    }
  } finally {
    for (const id of ids) await admin.deleteUser(id);
  }
});
