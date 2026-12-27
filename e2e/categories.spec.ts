import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("gasto mensual por categoría y presupuesto por moneda", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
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

    const { data: list } = await local
      .from("lists")
      .select("id")
      .eq("owner_id", ids[0])
      .single()
      .throwOnError();
    const { data: category } = await local
      .from("categories")
      .select("id")
      .eq("list_id", list.id)
      .eq("name", "Comida")
      .single()
      .throwOnError();
    await local
      .from("budgets")
      .insert({
        list_id: list.id,
        category_id: category.id,
        currency: "COP",
        amount: 500000,
      })
      .throwOnError();
    await local
      .from("transactions")
      .insert({
        list_id: list.id,
        category_id: category.id,
        currency: "COP",
        amount: 320000,
        kind: "expense",
        created_by: ids[0],
        note: "Mercado",
        occurred_on: await page.evaluate(() =>
          new Intl.DateTimeFormat("sv-SE").format(new Date()),
        ),
      })
      .throwOnError();
    await page.goto("/es/categories");
    const progress = page.getByRole("progressbar", { name: /Comida/ });
    await expect(progress).toHaveAttribute("aria-valuenow", "64");
    await expect(page.getByRole("progressbar")).toHaveCount(1);
    for (const currency of ["USD", "COP"]) {
      await local
        .from("lists")
        .update({ currency })
        .eq("id", list.id)
        .throwOnError();
      await page.reload();
      await expect(
        page.locator("header:visible").getByText(currency, { exact: true }),
      ).toBeVisible();
      if (currency === "USD") await expect(progress).toHaveCount(0);
      else await expect(progress).toHaveAttribute("aria-valuenow", "64");
    }
    await page.getByRole("button", { name: /Comida/ }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Eliminar categoría" })
      .click();
    const undo = page.getByRole("button", { name: "Deshacer" });
    await Promise.all([
      expect(undo).toBeVisible(),
      expect(
        page
          .getByText("Sin categoría", { exact: true })
          .filter({ visible: true }),
      ).toBeVisible(),
    ]);
    await undo.click();
    await expect(progress).toHaveAttribute("aria-valuenow", "64");
  } finally {
    for (const id of ids) {
      await local.from("lists").delete().eq("owner_id", id).throwOnError();
      const { error } = await admin.deleteUser(id);
      if (error) throw error;
    }
  }
});
