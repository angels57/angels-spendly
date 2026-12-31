import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

async function downloadCsv(page: Page, locale: "es" | "en") {
  await page.goto(`/${locale}/settings`);
  const pending = page.waitForEvent("download");
  await page.locator('a[download][href$="/settings/export"]:visible').click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/^spendly-.*\.csv$/);
  return (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
}

test("conserva el ingreso sin categoría y aísla movimientos y CSV", async ({
  page,
  browser,
}) => {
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
    await target.goto("/es/transactions");
    await expect(
      target
        .getByRole("status")
        .filter({ hasText: "No hay movimientos este mes." }),
    ).toBeVisible();
  }

  try {
    await login(page);
    const dialog = page.getByRole("dialog");
    await page.getByRole("button", { name: "Añadir movimiento" }).click();
    await dialog.getByLabel("Monto").fill("42500");
    await dialog
      .getByRole("combobox", { name: "Categoría" })
      .selectOption({ label: "💼 Sueldo" });
    await dialog.getByLabel("Nota").fill("Pago inicial");
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: /Pago inicial/ }).click();
    await dialog.getByLabel("Nota").fill("Pago editado");
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog).toBeHidden();
    const row = page.getByRole("button", { name: /Pago editado/ });
    await row.click();
    await dialog.getByRole("button", { name: "Eliminar movimiento" }).click();
    await expect(row).toHaveCount(0);
    const savedIncome = async () => {
      const { count } = await local
        .from("transactions")
        .select("id", { head: true, count: "exact" })
        .eq("created_by", ids[0])
        .eq("kind", "income")
        .eq("note", "Pago editado")
        .eq("amount", 42500)
        .throwOnError();
      return count;
    };
    await expect.poll(savedIncome).toBe(0);
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect.poll(savedIncome).toBe(1);
    await expect(row).toBeVisible();

    await page.goto("/es/categories");
    const salary = page.getByRole("button", { name: /Sueldo/ });
    await salary.click();
    await dialog.getByRole("button", { name: "Eliminar categoría" }).click();
    await expect(dialog).toBeHidden();
    await expect(salary).toHaveCount(0);
    await page.goto("/es/transactions");
    await expect(row).toBeVisible();
    await expect(row).not.toContainText("Sueldo");
    const search = page.getByRole("searchbox");
    const noMatch = page
      .getByRole("status")
      .filter({ hasText: "Ningún movimiento coincide con los filtros." });
    await search.fill("inicial");
    await expect(noMatch).toBeVisible();
    await search.fill("editado");
    await expect(row).toBeVisible();
    const category = page.getByRole("combobox", {
      name: "Filtrar por categoría",
    });
    await category.selectOption({ label: "🍔 Comida" });
    await expect(noMatch).toBeVisible();
    await category.selectOption("none");
    await expect(row).toBeVisible();

    const header = "Fecha;Nota;Categoría;Tipo;Monto;Moneda;Origen";
    expect(await downloadCsv(page, "es")).toEqual([
      header,
      expect.stringMatching(
        /^\d{4}-\d\d-\d\d;Pago editado;Sin categoría;Ingreso;42500,00;COP;Manual$/,
      ),
    ]);
    expect(await downloadCsv(page, "en")).toEqual([
      "Date,Note,Category,Type,Amount,Currency,Source",
      expect.stringMatching(
        /^\d{4}-\d\d-\d\d,Pago editado,Uncategorized,Income,42500\.00,COP,Manual$/,
      ),
    ]);
    // Todas las fechas coinciden. Solo el ID desempata entre páginas.
    const { data: list } = await local
      .from("lists")
      .select("id")
      .eq("owner_id", ids[0])
      .single()
      .throwOnError();
    const seed = Array.from({ length: 1002 }, (_, i) => ({
      list_id: list.id,
      created_by: ids[0],
      amount: i === 1001 ? 3 : 1,
      currency: i === 1001 ? "USD" : "COP",
      kind: i === 1001 ? "income" : "expense",
      note: "Lote*" + i,
      occurred_on: "2025-01-10",
      created_at: "2025-01-10T12:00:00Z",
    }));
    await local.from("transactions").insert(seed).throwOnError();
    await page.goto("/es/transactions?month=2025-01&q=Lote%2A");
    const seen = new Set<string>();
    for (let i = 1; i <= 21; i++) {
      const rows = page.getByRole("button", { name: /Lote\*/ });
      await expect(rows).toHaveCount(i === 21 ? 2 : 50);
      const summary = page.getByRole("region", {
        name: "Resumen de movimientos",
      });
      await expect(summary).toContainText("1002 movimientos");
      await expect(summary).toContainText(/1[.,]?001/);
      for (const label of await rows.allTextContents())
        seen.add(label.match(/Lote\*\d+/)![0]);
      if (i < 21) {
        await page.locator('a[rel="next"]:visible').click();
        await expect(page).toHaveURL(new RegExp("page=" + (i + 1) + "$"));
        await expect
          .poll(async () =>
            seen.has(
              (await rows.first().textContent())?.match(/Lote\*\d+/)?.[0] ?? "",
            ),
          )
          .toBe(false);
      }
    }
    expect(seen.size).toBe(1002);
    await page.getByRole("link", { name: "Limpiar filtros" }).click();
    await expect(page).toHaveURL(/transactions\?month=2025-01$/);
    await expect(search).toHaveValue("");
    await expect(page.getByRole("button", { name: /Lote\*/ })).toHaveCount(50);
    expect(await downloadCsv(page, "es")).toHaveLength(1004);
    const other = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    try {
      await login(other);
      await expect(other.getByText("Pago editado")).toHaveCount(0);
      expect(await downloadCsv(other, "es")).toEqual([header]);
      await other.goto("/es");
      const entry = other.getByLabel("Nuevo gasto");
      await entry.fill("cafe 2500");
      const save = other.getByRole("button", { name: "Guardar gasto" });
      await expect(save).toBeEnabled();
      await other.context().setOffline(true);
      try {
        await save.click();
        await expect(entry).toHaveValue("cafe 2500");
        await expect(entry).toBeDisabled();
        await expect(
          other.getByRole("status").filter({ hasText: "Sin conexión" }),
        ).toBeVisible();
      } finally {
        await other.context().setOffline(false);
      }
      await expect(entry).toHaveValue("");
      await expect
        .poll(async () => {
          const { count } = await local
            .from("transactions")
            .select("id", { head: true, count: "exact" })
            .eq("created_by", ids[1])
            .throwOnError();
          return count;
        })
        .toBe(1);
      expect(await downloadCsv(other, "es")).toHaveLength(2);
    } finally {
      await other.close();
    }
  } finally {
    await Promise.all(
      ids.map(async (id) => {
        await local.from("lists").delete().eq("owner_id", id).throwOnError();
        const { error } = await admin.deleteUser(id);
        if (error) throw error;
      }),
    );
  }
});
