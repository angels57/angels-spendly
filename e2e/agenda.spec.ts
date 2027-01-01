import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

test("agenda and early settlement", async ({ page }) => {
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

    const list = (
      await local
        .from("lists")
        .select("id")
        .eq("owner_id", data.user.id)
        .single()
        .throwOnError()
    ).data!;
    const base = {
      list_id: list.id,
      currency: "COP",
      created_by: data.user.id,
    };
    const cat = (
      await local
        .from("categories")
        .select("id")
        .eq("list_id", list.id)
        .eq("kind", "expense")
        .limit(1)
        .single()
        .throwOnError()
    ).data!;
    await local
      .from("pay_plans")
      .insert({
        list_id: list.id,
        currency: "COP",
        income: 160000000,
        obligations: 58000000,
        needs: 20000000,
        wants: 10000000,
        savings: 5000000,
        extra: 0,
        categories: [cat.id],
        first_day: 15,
        second_day: 31,
      })
      .throwOnError();
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/Bogota",
    });
    const d = new Date(today + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + 1);
    const due = d.toISOString().slice(0, 10);
    await local
      .from("recurring_transactions")
      .insert(
        ["Caja Social", "Casa"].map((note, i) => ({
          ...base,
          note,
          kind: "expense",
          amount: i ? 300000 : 280000,
          start_date: due,
          next_run: due,
        })),
      )
      .throwOnError();
    await local
      .from("transactions")
      .insert([
        {
          ...base,
          note: "Pago banco",
          amount: 280000,
          kind: "expense",
          occurred_on: today,
        },
        {
          ...base,
          note: "Ingreso",
          amount: 1500000,
          kind: "income",
          occurred_on: today,
        },
      ])
      .throwOnError();
    for (const route of ["plan/tasks", "recurring"]) {
      await page.goto("/es/" + route);
      await expect(
        page.locator(
          route === "recurring"
            ? ".payment-summary:visible"
            : ".v4-banner:visible",
        ),
      ).toBeVisible();
      await expect(
        page
          .locator("details summary:visible")
          .filter({ hasText: /(Completadas|Registrados)\s*·\s*0$/ }),
      ).toHaveCount(0);
      if (route === "recurring")
        await expect(
          page
            .locator(".v4-row small")
            .filter({ hasText: /^\d{1,2}\s+\p{L}{3,}/u }),
        ).toHaveCount(0);
      for (const width of [390, 820, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 844 : 950,
        });
        await page.waitForTimeout(290);
        expect(
          await page
            .locator("#app-scroll")
            .evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBe(0);
        await page.screenshot({
          path: test
            .info()
            .outputPath(
              (route === "recurring" ? "agenda" : "tasks") + width + ".png",
            ),
        });
      }
    }
    // Un pago pendiente no es un exceso: va en el color del texto.
    expect(
      await page
        .locator(".payment-row b")
        .first()
        .evaluate(
          (el) =>
            getComputedStyle(el).color ===
            getComputedStyle(document.body).color,
        ),
    ).toBe(true);
    await page
      .locator(".v4-row:visible")
      .filter({ hasText: "Caja Social" })
      .first()
      .click();
    page.once("dialog", (x) => x.accept());
    await page.getByRole("button", { name: /Pago banco/ }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.locator(".v4-sum:visible")).toContainText("300.000");
    const member = createClient(API_URL, process.env.PUBLISHABLE_KEY!);
    await member.auth.signInWithPassword({ email, password });
    await member
      .rpc("generate_recurring", { p_list_id: list.id, p_until: due })
      .throwOnError();
    // Reaching the due date no longer posts expenses.
    const rule = await local
      .from("recurring_transactions")
      .select("id,next_run")
      .eq("list_id", list.id)
      .eq("note", "Casa")
      .single()
      .throwOnError();
    expect(rule.data.next_run).toBe(due);
    const args = {
      p_list: list.id,
      p_rule: rule.data.id,
      p_due: due,
      p_paid: today,
      p_cents: 29500000,
      p_currency: "COP",
    };
    const results = await Promise.all([
      member.rpc("agenda_pay", args).throwOnError(),
      member.rpc("agenda_pay", args).throwOnError(),
    ]);
    expect(results.map((r) => r.data).sort()).toEqual([false, true]);
    const posted = await local
      .from("transactions")
      .select("amount,agenda_due")
      .eq("recurring_id", rule.data.id)
      .throwOnError();
    expect(posted.data).toEqual([{ amount: 295000, agenda_due: due }]);
    // Deleting the payment reopens the installment. Undo covers it again.
    const nextRun = async () =>
      (
        await local
          .from("recurring_transactions")
          .select("next_run")
          .eq("id", rule.data.id)
          .single()
          .throwOnError()
      ).data!.next_run;
    await page.goto("/es/transactions");
    await page.getByRole("button", { name: /Casa/ }).first().click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Eliminar movimiento" })
      .click();
    await expect.poll(nextRun).toBe(due);
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect.poll(nextRun).not.toBe(due);
    const restored = await local
      .from("transactions")
      .select("amount,agenda_due")
      .eq("recurring_id", rule.data.id)
      .throwOnError();
    expect(restored.data).toEqual(posted.data);
    // Undo right after confirming a payment in the calendar.
    const later = new Date(today + "T12:00:00Z");
    later.setUTCDate(later.getUTCDate() - 2);
    const overdue = later.toISOString().slice(0, 10);
    const light = await local
      .from("recurring_transactions")
      .insert({
        ...base,
        note: "Energía",
        kind: "expense",
        amount: 90000,
        start_date: overdue,
        next_run: overdue,
      })
      .select("id")
      .single()
      .throwOnError();
    const count = async () =>
      (
        await local
          .from("transactions")
          .select("id")
          .eq("recurring_id", light.data.id)
          .throwOnError()
      ).data!.length;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/es");
    const advice = page.locator(".home-notice:visible");
    await expect(advice).toHaveAttribute("data-advice", "overdue");
    await expect(advice).toContainText("Energía");
    // What is urgent comes before the month's card.
    expect((await advice.boundingBox())!.y).toBeLessThan(
      (await page.locator(".spend-card:visible").boundingBox())!.y,
    );
    await advice.getByRole("link", { name: "Ir a pagar" }).click();
    await page
      .locator(".payment-row:visible")
      .filter({ hasText: "Energía" })
      .first()
      .click();
    await page.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(page.getByText(/Energía · .*pago registrado/)).toBeVisible();
    expect(await count()).toBe(1);
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect.poll(count).toBe(0);
    // One simulator answers with cash and discretionary money.
    await page.goto("/es");
    await page.locator(".balance-trigger:visible").click();
    await page.getByRole("button", { name: "Simular una compra" }).click();
    const simulator = page.getByRole("dialog", {
      name: "Proyección y simulador",
    });
    const question = simulator.getByLabel("Simular una compra");
    await question.fill("zapatos 300 mil");
    await expect(simulator).toContainText(
      /Tienes el dinero, pero supera tus gustos en .*200\.000/,
    );
    await question.fill("libro 50 mil");
    await expect(simulator).toContainText(/entra en tus gustos.*50\.000/);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    // Doubtful amounts warn before saving, and a saved expense can be undone.
    const entry = page.getByLabel("Nuevo gasto", { exact: true });
    await entry.fill("almuerzo -500");
    await entry.press("Enter");
    await expect(page.getByText(/sin el signo menos/)).toBeVisible();
    await entry.fill("café 5 mil y taxi 12 mil");
    await expect(page.getByText(/Solo se guardará/)).toBeVisible();
    await entry.fill("almuerzo 25");
    await page.getByRole("button", { name: /Quisiste decir/ }).click();
    await expect(entry).toHaveValue("almuerzo 25 mil");
    await entry.press("Enter");
    const saved = async () =>
      (
        await local
          .from("transactions")
          .select("amount")
          .eq("list_id", list.id)
          .eq("note", "Almuerzo")
          .throwOnError()
      ).data;
    await expect.poll(saved).toEqual([{ amount: 25000 }]);
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect.poll(saved).toEqual([]);
    const tx = await local
      .from("transactions")
      .select("agenda_due,occurred_on")
      .eq("list_id", list.id)
      .eq("amount", 280000)
      .throwOnError();
    expect(tx.data).toEqual([{ agenda_due: due, occurred_on: today }]);
  } finally {
    await local
      .from("lists")
      .delete()
      .eq("owner_id", data.user.id)
      .throwOnError();
    await local.auth.admin.deleteUser(data.user.id);
  }
});
