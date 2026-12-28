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

    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/es/transactions");
      await expect(page.locator(".desk-title a:visible")).toBeVisible();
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
    await expect(page.getByText("Estás al día")).toBeVisible();
    await page.route("**/api/version", (route) =>
      route.fulfill({ json: { version: "100.0.0" } }),
    );
    await page.getByText("Buscar actualizaciones").click();
    await expect(page.getByText("Actualizar a v100.0.0")).toBeVisible();
    await page.getByText("Historial de versiones", { exact: true }).click();
    await expect(page.getByText(/v0.1.0 ·/)).toBeVisible();
  } finally {
    await local
      .from("lists")
      .delete()
      .eq("owner_id", data.user.id)
      .throwOnError();
    await local.auth.admin.deleteUser(data.user.id);
  }
});
