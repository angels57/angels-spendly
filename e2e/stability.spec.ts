import { resolve } from "node:path";
import { seedPlan } from "./seed-plan";
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

test("accessibility and page budget across screens", async ({ page }) => {
  test.setTimeout(420000);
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
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript({
      path: resolve("node_modules/axe-core/axe.min.js"),
    });
    for (const [width, height] of [
      [390, 844],
      [834, 1194],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      if (width === 390) {
        await page.goto("/es/login");
        await page.locator("#email").fill(email);
        await page.locator("#password").fill(password);
        await page.locator("button[type=submit]").click();
        await expect(page).toHaveURL(/\/es\/?$/);
        await seedPlan(page, local, data.user.id);
      }
      for (const path of [
        "",
        "transactions",
        "categories",
        "plan",
        "plan/edit",
        "plan/budget",
        "plan/tasks",
        "plan/credits",
        "plan/savings",
        "plan/report",
        "recurring",
        "settings",
      ]) {
        await page.emulateMedia({
          colorScheme: width === 834 ? "dark" : "light",
        });
        await page.goto("/es/" + path);
        if (path.startsWith("plan/") && path !== "plan/edit")
          await expect(page.locator("h1:visible").first()).toBeVisible();
        await expect(page.locator("#app-scroll")).toBeVisible();
        if (!path) await expect(page.getByLabel("Nuevo gasto")).toBeEnabled();
        if (path === "categories")
          await expect(page.locator(".category-page:visible")).toBeVisible();
        await page.evaluate(() => document.fonts.ready.then(() => true));
        const result = await page.evaluate(async () => {
          const engine = (
            window as unknown as { axe: typeof import("axe-core") }
          ).axe;
          const nav = performance.getEntriesByType(
            "navigation",
          )[0] as PerformanceNavigationTiming;
          const scripts = performance
            .getEntriesByType("resource")
            .filter((r) =>
              r.name.split("?")[0].endsWith(".js"),
            ) as PerformanceResourceTiming[];
          const audit = await engine.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
          });
          return {
            dom: Math.round(nav.domContentLoadedEventEnd),
            kb: Math.round(
              scripts.reduce((sum, r) => sum + r.encodedBodySize, 0) / 1024,
            ),
            passes: audit.passes.length,
            issues: audit.violations.map((v) => [
              v.id,
              v.nodes.map((n) => n.target.join(" ")).slice(0, 3),
              v.nodes[0].failureSummary?.slice(0, 170),
            ]),
          };
        });
        console.log("CHECK", width, path || "home", JSON.stringify(result));
        expect.soft(result.passes).toBeGreaterThan(0);
        expect.soft(result.issues).toEqual([]);
        expect.soft(result.dom).toBeGreaterThan(0);
        expect.soft(result.dom).toBeLessThan(5000);
        expect.soft(result.kb).toBeLessThan(1500);
      }
      await page.goto("/es");
      const entry = page.getByLabel("Nuevo gasto");
      await expect(entry).toBeEnabled();
      await expect
        .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
        .toBe(true);
      await entry.fill("Cafe " + width);
      await page.context().setOffline(true);
      try {
        await page.getByRole("button", { name: "Guardar gasto" }).click();
        await expect(entry).toBeDisabled();
        await expect(entry).toHaveValue("Cafe " + width);
        await expect(
          page.getByText("Sin conexión", { exact: true }),
        ).toBeVisible();
      } finally {
        await page.context().setOffline(false);
      }
      await expect(entry).toHaveValue("");
      await page.reload();
      const { data: rows } = await local
        .from("transactions")
        .select("amount")
        .eq("created_by", data.user.id)
        .eq("kind", "expense")
        .eq("amount", width)
        .throwOnError();
      expect(rows).toHaveLength(1);
      await page.context().setOffline(true);
      try {
        await page.goto("/es/transactions");
        await expect(
          page.getByRole("heading", { name: "Sin conexión" }),
        ).toBeVisible();
        await expect(page.getByText(/Bicicleta/)).toHaveCount(0);
      } finally {
        await page.context().setOffline(false);
      }
      // The offline page reloads itself when the network returns.
      await expect(
        page.getByRole("heading", { name: "Sin conexión" }),
      ).toHaveCount(0);
      await page.waitForLoadState("load");
      await page.goto("/es");
      await expect(entry).toBeEnabled();
    }
    expect(errors).toEqual([]);
  } finally {
    await local
      .from("lists")
      .delete()
      .eq("owner_id", data.user.id)
      .throwOnError();
    await local.auth.admin.deleteUser(data.user.id);
  }
});
