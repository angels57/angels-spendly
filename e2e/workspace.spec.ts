import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

test("desktop navigation, drawers and release checks", async ({ page }) => {
  const { API_URL, SERVICE_ROLE_KEY } = process.env;
  if (
    !API_URL ||
    !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(API_URL) ||
    !SERVICE_ROLE_KEY
  )
    throw Error("Local Supabase required");
  const local = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = "layout-" + randomUUID() + "@example.com",
    password = "Qa1!" + randomUUID();
  const { data, error } = await local.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { locale: "es" },
  });
  if (error) throw error;
  try {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/es/login");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.locator("button[type=submit]").click();
    await expect(page).toHaveURL(/\/es\/?$/);

    await page.evaluate(() => {
      document.documentElement.style.fontSize = "125%";
    });
    const draft = page.getByLabel("Nuevo gasto");
    await draft.fill("Atlas 2500");
    await draft.evaluate((el) =>
      (el as HTMLInputElement).setSelectionRange(1, 4),
    );
    for (const width of [701, 700]) {
      await page.setViewportSize({ width, height: 850 });
      await expect(page.locator(".inline-dock .quick-dock")).toHaveCount(
        width === 701 ? 1 : 0,
      );
      await expect(draft).toBeFocused({ timeout: 2000 });
      expect(
        await draft.evaluate((el) => [
          (el as HTMLInputElement).selectionStart,
          (el as HTMLInputElement).selectionEnd,
        ]),
      ).toEqual([1, 4]);
    }
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/es/transactions");
      await expect(page.locator(".desk-title a:visible")).toHaveCount(2);
      if (width >= 1000) {
        const toggle = page.locator(".rail-toggle");
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await toggle.click();
      }
      await page.getByRole("button", { name: "Añadir movimiento" }).click();
      const panel = page.locator(".entry-panel:visible");
      await expect(panel).toBeVisible();
      await expect
        .poll(async () =>
          Math.round(
            (await panel.boundingBox())!.x + (await panel.boundingBox())!.width,
          ),
        )
        .toBe(width >= 1000 ? width : Math.round((width + 448) / 2));
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    }
    await page.goto("/es/settings");
    const logout = page.getByRole("button", { name: "Cerrar sesión" });
    await expect(logout).toBeVisible();
    expect
      .soft(
        await logout.evaluate((el) =>
          Boolean(
            document
              .querySelector('a[href*="/settings/export"]')!
              .compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
          ),
        ),
      )
      .toBe(true);
    await page.goto("/es/reset-password");
    await page.locator("input[name=password]").fill("1234567");
    await expect
      .soft(page.locator("#password-min"))
      .toContainText("8", { timeout: 1000 });
    await page.goto("/es/transactions");
    await expect
      .soft(page.locator('a[href$="/recurring"]:visible'))
      .toHaveCount(1, { timeout: 1000 });
    await page.goto("/es/categories");
    await expect(page.locator(".category-page:visible")).toBeVisible();
    await expect
      .soft(page.locator(".category-page:visible li").getByText(/^\$\s*0$/))
      .toHaveCount(0, { timeout: 1000 });
    for (const width of [700, 701, 768, 820, 834, 999, 1000, 1024, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const nav = page.locator(".spendly-nav:visible");
      await expect(nav.locator(".more-trigger:visible")).toHaveCount(
        width <= 700 ? 1 : 0,
      );
      await expect
        .soft(nav.locator('a[href$="/transactions"]:visible'))
        .toHaveAttribute("aria-current", "page", { timeout: 900 });
      if (width >= 701 && width < 1000) {
        const label = nav.locator(".wide-link span:visible").first();
        expect
          .soft(
            await label.evaluate((e) =>
              parseFloat(getComputedStyle(e).fontSize),
            ),
          )
          .toBeGreaterThanOrEqual(13);
        expect
          .soft(await label.evaluate((e) => e.scrollWidth <= e.clientWidth))
          .toBe(true);
      }
    }
    await page.goto("/es/plan/report");
    await expect
      .soft(page.getByRole("link", { name: "Volver a Mi plan" }))
      .toHaveAttribute("href", "/es/plan", { timeout: 1000 });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/es/settings");
    await expect(page.getByText("Estás al día")).toBeVisible();
    await page.route("**/api/version", (route) =>
      route.fulfill({ json: { version: "100.0.0" } }),
    );
    await page.getByText("Buscar actualizaciones").click();
    await expect(page.getByText("Actualizar a v100.0.0")).toBeVisible();
    await page
      .locator("#app-scroll:visible summary:visible")
      .filter({ hasText: "Historial de versiones" })
      .click();
    await expect(
      page
        .locator("#app-scroll:visible")
        .getByText(/v0\.1\.0 ·/)
        .filter({ visible: true }),
    ).toBeVisible();
  } finally {
    await local
      .from("lists")
      .delete()
      .eq("owner_id", data.user.id)
      .throwOnError();
    await local.auth.admin.deleteUser(data.user.id);
  }
});
