import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

async function inSettings(page: Page, check: () => Promise<void>) {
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
    await check();
  } finally {
    for (const id of ids) {
      await local.from("lists").delete().eq("owner_id", id).throwOnError();
      const { error } = await admin.deleteUser(id);
      if (error) throw error;
    }
  }
}

async function enable(page: Page) {
  await page
    .getByRole("button", { name: "Usar sin conexión en este dispositivo" })
    .click({ timeout: 10000 });
  await expect(page.getByText("Listo sin conexión")).toBeVisible();
}

test("arranque en frío", async ({ page, context }) => {
  await inSettings(page, async () => {
    await enable(page);
    await page.close();
    await context.setOffline(true);
    const reopened = await context.newPage();
    await reopened.goto("/es");
    await expect(
      reopened.getByLabel("Nuevo gasto", { exact: true }),
    ).toBeVisible();
  });
});

test("sin service worker no confirma la activación", async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, "serviceWorker");
  });
  await inSettings(page, async () => {
    await page
      .getByRole("button", { name: "Usar sin conexión en este dispositivo" })
      .click();
    await expect(
      page.getByText(/No se pudieron actualizar los datos locales/),
    ).toBeVisible();
    await expect(page.getByText("Listo sin conexión")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Borrar datos locales" }),
    ).toHaveCount(0);
  });
});

test("la sesión sobrevive a la pérdida de caché sin indicar disponibilidad", async ({
  page,
}) => {
  await inSettings(page, async () => {
    await enable(page);
    const removed = await page.evaluate(async () => {
      const keys = (await caches.keys()).filter((key) =>
        key.startsWith("spendly-shell-"),
      );
      return Promise.all(keys.map((key) => caches.delete(key)));
    });
    expect(removed).toContain(true);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Borrar datos locales" }),
    ).toBeVisible();
    await expect(
      page.getByText(/No se pudieron actualizar los datos locales/),
    ).toBeVisible();
    await expect(page.getByText("Listo sin conexión")).toHaveCount(0);
  });
});
