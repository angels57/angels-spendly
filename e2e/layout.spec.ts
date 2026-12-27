import { test, expect, type Locator } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

async function reachable(control: Locator) {
  await control.scrollIntoViewIfNeeded();
  expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect
    .poll(() =>
      control.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        );
      }),
    )
    .toBe(true);
}
test("shell, footer and touch targets", async ({ page }) => {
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
    const plan = page
      .getByRole("navigation")
      .getByRole("link", { name: "Plan", exact: true });
    await expect(plan).toBeVisible({ timeout: 6000 });
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [430, 932],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await reachable(plan);
      const entry = page.getByLabel("Nuevo gasto");
      await reachable(entry);
      await entry.fill("almuerzo 25 mil ayer");
      await reachable(page.getByRole("button", { name: "Guardar gasto" }));
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await entry.blur();
      await reachable(plan);
      await entry.clear();
      await entry.blur();
    }
    await plan.click();
    await expect(plan).toHaveAttribute("aria-current", "page");
    await expect(page.getByLabel("Nuevo gasto")).toBeHidden();

    const { data: list } = await local
      .from("lists")
      .select("id")
      .eq("owner_id", data.user.id)
      .single()
      .throwOnError();
    await local
      .from("transactions")
      .insert({
        list_id: list.id,
        created_by: data.user.id,
        amount: 3200000,
        currency: "COP",
        kind: "income",
        occurred_on: new Date().toLocaleDateString("sv-SE", {
          timeZone: "America/Bogota",
        }),
      })
      .throwOnError();
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/en");
    const amounts = page.locator("summary:visible strong");
    await expect(amounts).toHaveText([/COP\s*3,200,000/, /COP\s*3,200,000/]);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    for (const amount of await amounts.all()) {
      expect(
        await amount.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return new Set(
            Array.from(range.getClientRects(), (r) => Math.round(r.top)),
          ).size;
        }),
      ).toBe(1);
    }
    expect(
      await page.locator("#app-scroll").evaluate((el) => el.scrollWidth),
    ).toBeLessThanOrEqual(320);
  } finally {
    await local
      .from("lists")
      .delete()
      .eq("owner_id", data.user.id)
      .throwOnError();
    await local.auth.admin.deleteUser(data.user.id);
  }
});
