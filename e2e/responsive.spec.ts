import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

test("responsive layout across screens", async ({ page }) => {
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
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/es/login");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.locator("button[type=submit]").click();
    await expect(page).toHaveURL(/\/es\/?$/);

    const list = await local
      .from("lists")
      .select("id")
      .eq("owner_id", data.user.id)
      .single();
    const category = await local
      .from("categories")
      .select("id")
      .eq("list_id", list.data!.id)
      .eq("kind", "expense")
      .limit(1)
      .single();
    const { error: planError } = await local.from("pay_plans").insert({
      list_id: list.data!.id,
      currency: "COP",
      income: 160000000,
      obligations: 38000000,
      needs: 47150000,
      wants: 17500000,
      savings: 20000000,
      extra: 25000000,
      categories: [category.data!.id],
      first_day: 15,
      second_day: 31,
    });
    if (planError) throw planError;

    const today = await page.evaluate(() =>
      new Date().toLocaleDateString("sv-SE"),
    );
    const rules = await local.from("recurring_transactions").insert(
      [1043000, 480000].map((amount, i) => ({
        list_id: list.data!.id,
        created_by: data.user.id,
        amount,
        note: i ? "Bicicleta" : "Última cuota",
        currency: "COP",
        kind: "expense",
        start_date: today,
        next_run: today,
        credit_reminder: true,
      })),
    );
    if (rules.error) throw rules.error;
    const income = await local.from("transactions").insert(
      [
        { amount: 1923000, currency: "COP", occurred_on: "2020-01-01" },
        { amount: 20, currency: "USD", occurred_on: today },
        { amount: 50000, currency: "COP", occurred_on: "2099-01-01" },
      ].map((row) => ({
        ...row,
        list_id: list.data!.id,
        created_by: data.user.id,
        kind: "income",
      })),
    );
    if (income.error) throw income.error;

    for (const path of [
      "",
      "plan",
      "plan/budget",
      "plan/credits",
      "plan/savings",
      "plan/report",
      "plan/tasks",
      "plan/edit",
      "transactions",
      "categories",
      "settings",
      "recurring",
    ]) {
      await page.goto("/es/" + path);
      await expect(page.locator("#app-scroll")).toBeVisible();
      if (path === "categories")
        await expect(page.locator(".category-page:visible")).toBeVisible();
      if (path === "plan/edit")
        await expect(page.locator("input:visible").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [430, 932],
        [844, 390],
        [768, 1024],
        [820, 1180],
        [834, 1194],
        [1024, 768],
        [1280, 800],
        [1440, 900],
        [1920, 1080],
        ...(["", "plan/edit"].includes(path)
          ? [370, 371, 700, 701, 767, 999, 1000, 1100, 1101, 1149, 1150].map(
              (w) => [w, 900],
            )
          : []),
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        );
        await expect.soft
          .poll(
            () =>
              page
                .locator("#app-scroll")
                .evaluate((el) =>
                  Math.max(
                    el.scrollWidth - el.clientWidth,
                    document.documentElement.scrollWidth - innerWidth,
                  ),
                ),
            { message: path + " " + width, timeout: 1200 },
          )
          .toBeLessThanOrEqual(1);
        if ([390, 834, 1440].includes(width)) {
          await page.mouse.move(0, 0);
          await page.screenshot({
            animations: "disabled",
            path: test
              .info()
              .outputPath(
                (path || "inicio").replace("/", "-") + "-" + width + ".png",
              ),
          });
        }
      }
    }
  } finally {
    await local
      .from("lists")
      .delete()
      .eq("owner_id", data.user.id)
      .throwOnError();
    await local.auth.admin.deleteUser(data.user.id);
  }
});
