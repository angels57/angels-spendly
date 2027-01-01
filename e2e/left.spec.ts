import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("lo que queda hasta cobrar, préstamos y búsqueda", async ({ page }) => {
  const { API_URL, SERVICE_ROLE_KEY } = process.env;
  if (
    !API_URL ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(API_URL) ||
    !SERVICE_ROLE_KEY
  )
    throw Error("Local Supabase required");
  const local = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = "left-" + randomUUID() + "@example.com",
    password = "Qa1!" + randomUUID();
  const { data, error } = await local.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { locale: "es" },
  });
  if (error) throw error;
  const id = data.user.id;
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/es/login");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.locator("button[type=submit]").click();
    await expect(page).toHaveURL(/\/es\/?$/);
    const list = (
      await local
        .from("lists")
        .select("id")
        .eq("owner_id", id)
        .single()
        .throwOnError()
    ).data!.id;
    const category = (
      await local
        .from("categories")
        .select("id")
        .eq("list_id", list)
        .eq("kind", "expense")
        .limit(1)
        .single()
        .throwOnError()
    ).data!.id;
    const today = await page.evaluate(() =>
      new Date().toLocaleDateString("sv-SE"),
    );
    // Tomorrow must fall before the next payday whatever the day of the run.
    const day = Number(today.slice(8));
    await local
      .from("pay_plans")
      .insert({
        list_id: list,
        currency: "COP",
        income: 160000000,
        obligations: 0,
        needs: 40000000,
        wants: 20000000,
        savings: 20000000,
        extra: 0,
        categories: [category],
        first_day: day === 13 || day === 14 ? 20 : 15,
        second_day: day >= 27 ? 27 : 31,
      })
      .throwOnError();
    await local
      .from("transactions")
      .insert(
        [
          {
            kind: "income",
            amount: 1000000,
            occurred_on: today,
            note: "Sueldo",
          },
          {
            kind: "expense",
            amount: 7000,
            occurred_on: "2020-03-10",
            note: "Café viejo",
          },
        ].map((row) => ({
          ...row,
          list_id: list,
          created_by: id,
          currency: "COP",
        })),
      )
      .throwOnError();

    const left = page.locator(".balance-trigger:visible b");
    await page.goto("/es");
    // 1.000.000 − 7.000 − 200.000 of savings still to set aside.
    await expect(left).toHaveText(/793\.000/);

    // Setting money aside moves it: what is left does not change.
    await page.goto("/es/plan/savings");
    await local
      .from("pockets")
      .insert({
        id: randomUUID(),
        list_id: list,
        currency: "COP",
        name: "Viaje",
        opening: 0,
      })
      .throwOnError();
    await page.reload();
    await page.getByRole("button", { name: "Aportar", exact: true }).click();
    await page.getByRole("dialog").locator("input").first().fill("50000");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Aportar|Guardar/ })
      .click();
    await expect(page.getByText(/Aportar · Viaje/)).toBeVisible();
    await page.goto("/es");
    await expect(left).toHaveText(/793\.000/);

    // An expense dated before payday is already taken out.
    const input = page.getByLabel("Nuevo gasto", { exact: true });
    await input.fill("tenis 40 mil mañana");
    await expect(
      page.getByText(/Ya se resta de lo que te queda/),
    ).toBeVisible();
    await input.press("Enter");
    await expect(left).toHaveText(/753\.000/);

    // A repayment said out loud is a repayment, and it can be undone.
    await input.fill("Le presté 100 mil a Ana");
    await input.press("Enter");
    await expect(left).toContainText("653.000");
    await input.fill("Ana me pagó 20 mil");
    await input.press("Enter");
    await expect(left).toContainText("673.000");
    await page.getByRole("button", { name: "Deshacer" }).first().click();
    await expect(left).toContainText("653.000");

    // A loan recorded by mistake can be deleted, in Plan → Loans.
    await page.goto("/es/plan/credits");
    await page
      .locator("#app-scroll")
      .getByText("Historial", { exact: true })
      .click();
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", { name: /Eliminar préstamo de Ana/ })
      .click();
    await expect(page.getByText("Ana")).toHaveCount(0);
    await page.goto("/es");
    await expect(left).toContainText("753.000");

    // Search without accents, in every month.
    await page.goto("/es/transactions?q=cafe");
    await expect(page.getByText("Café viejo")).toHaveCount(0);
    await page.getByRole("link", { name: "Buscar en todos los meses" }).click();
    await expect(page.getByText("Café viejo").first()).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Todos los meses" }),
    ).toBeVisible();

    // A reset link that no longer works says so.
    await page.context().clearCookies();
    await page.goto("/es/reset-password");
    await expect(
      page.getByText("El enlace no es válido o ya caducó."),
    ).toBeVisible();
  } finally {
    await local.from("lists").delete().eq("owner_id", id).throwOnError();
    await local.auth.admin.deleteUser(id);
  }
});
