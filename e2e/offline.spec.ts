import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("arranque en frío", async ({ page, context }) => {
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
    await page.goto("/es/settings");
    await page
      .getByRole("button", { name: "Usar sin conexión en este dispositivo" })
      .click({ timeout: 10000 });
    await expect(page.getByText("Listo sin conexión")).toBeVisible();
    await page.close();
    await context.setOffline(true);
    const reopened = await context.newPage();
    await reopened.goto("/es");
    await expect(
      reopened.getByLabel("Nuevo gasto", { exact: true }),
    ).toBeVisible();
  } finally {
    for (const id of ids) {
      await local.from("lists").delete().eq("owner_id", id).throwOnError();
      const { error } = await admin.deleteUser(id);
      if (error) throw error;
    }
  }
});
