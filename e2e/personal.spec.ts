import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("préstamos personales desde el inicio móvil", async ({ page }) => {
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
    const input = page.getByLabel("Nuevo gasto", { exact: true });
    await input.fill("Juan me prestó 500 hasta mañana");
    await expect(page.getByText("Préstamo recibido · Juan")).toBeVisible();
    await input.press("Enter");
    await expect(page.locator(".balance-trigger")).toContainText("500");
    await input.fill("Le devolví 200 a Juan");
    await input.press("Enter");
    await expect(page.locator(".balance-trigger")).toContainText("300");
    // Personal loans are managed in Plan → Loans.
    await page.goto("/es/plan/credits");
    await page.getByRole("button", { name: "Pagar", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Pagar/ })
      .click();
    await expect(
      page.getByRole("button", { name: "Pagar", exact: true }),
    ).toHaveCount(0);
    await page.goto("/es");
    await expect(page.locator(".balance-trigger")).not.toContainText("300");
    await input.fill("Le presté 250 a Ana");
    await input.press("Enter");
    await expect(page.locator(".balance-trigger")).toContainText("250");
    await page.goto("/es/plan/credits");
    await page.getByRole("button", { name: "Sin fecha" }).click();
    await page
      .getByLabel("Fecha de devolución", { exact: true })
      .fill("2099-12-20");
    await page.getByRole("button", { name: "Guardar fecha" }).click();
    await expect(page.getByRole("button", { name: /2099/ })).toBeVisible();
    await page.goto("/es");
    await input.fill("Ana me devolvió 250");
    await input.press("Enter");
    await expect(page.locator(".balance-trigger")).not.toContainText("250");
    await page.goto("/es/plan");
    await page.getByRole("link", { name: "Configurar quincena" }).click();
    const next = page.getByRole("button", { name: "Continuar" });
    await page.locator('[name="income"]').fill("10000");
    await next.click();
    for (const key of ["obligations", "needs", "savings", "extra"]) {
      await page.locator('input[name="' + key + '"]').fill("1000");
    }
    await next.click();
    await page.locator('[name="wants"]').fill("5000");
    await page.locator('input[name="categories"]').first().check();
    await page.getByRole("button", { name: "Guardar plan" }).click();
    await expect(page.getByText("Gastos de la quincena").first()).toBeVisible();
    await page.goto("/es");
    await input.fill("María me prestó 750 hasta la próxima quincena");
    await input.press("Enter");
    // 750 in hand minus 1.000 still to save.
    await expect(page.locator(".balance-trigger")).toContainText(
      /Te falta hasta cobrar.*250/,
    );
    await page.goto("/es/plan");
    await expect(
      page.getByText(/Próxima quincena.*750.*250/).first(),
    ).toBeVisible();
  } finally {
    for (const id of ids) {
      await local.from("lists").delete().eq("owner_id", id).throwOnError();
      const { error } = await admin.deleteUser(id);
      if (error) throw error;
    }
  }
});
