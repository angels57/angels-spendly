import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { en } from "../src/i18n/dictionaries/en";
import { es } from "../src/i18n/dictionaries/es";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  actionTimeout: 10000,
  serviceWorkers: "block",
});

async function mockVoice(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("spendly:on-device-ai", "1");
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  // Turbopack de producción. Simular solo la carga de Whisper, primero
  // fallida y luego exitosa, sin descargar pesos ni sustituir la UI.
  await page.route("**/_next/static/chunks/*.js*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /("SpeechToText",0,class\{[^}]*?constructor\([^)]*\)\{)/,
      `$1this.load=async()=>{if(!window.voiceRetried){window.voiceRetried=true;throw Error("offline")}};`,
    );
    await route.fulfill({ response, body });
  });
  await page.route("https://huggingface.co/**", (route) => route.abort());
}

async function capture(page: Page, name: string) {
  await page.screenshot({
    path: test.info().outputPath(name + ".png"),
    animations: "disabled",
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
}

for (const lang of ["es", "en"] as const) {
  test(`móvil ${lang}: voz, entrada escrita y edición sin categoría`, async ({
    page,
  }) => {
    const { API_URL, SERVICE_ROLE_KEY } = process.env;
    if (
      !API_URL ||
      !/^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(API_URL) ||
      !SERVICE_ROLE_KEY
    ) {
      throw Error(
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
    const email = `mobile-${randomUUID()}@example.com`;
    const password = `Qa1!${randomUUID()}`;
    const { data, error } = await admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { locale: lang },
    });
    if (error) throw error;
    const t = { es, en }[lang];
    try {
      await mockVoice(page);
      await page.goto(`/${lang}/login`);
      await page.locator('[name="email"]').fill(email);
      await page.locator('[name="password"]').fill(password);
      await page.locator('button[type="submit"]').tap();
      await expect(page).toHaveURL(new RegExp(`/${lang}/?$`));
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      const entry = page.getByLabel(t.quickAdd.label);
      await expect(
        page.getByRole("heading", { name: t.homeDesign.first }),
      ).toBeVisible();
      await expect(page.locator(".home-summary .spend-advice")).toHaveCount(0);
      await entry.fill("Atlas");
      await entry.press("Enter");
      await expect(
        page.locator(".quick-dock:visible [role=alert]"),
      ).toContainText(t.quickAdd.missingAmount);
      await entry.fill("");
      await capture(page, "first");
      await button(t.homeDesign.tryExample).tap();
      await expect(entry).toBeFocused();
      await expect(entry).toHaveValue(
        lang === "es" ? "Almuerzo 25 mil" : "Lunch 25",
      );
      const { count } = await local
        .from("transactions")
        .select("id", { head: true, count: "exact" })
        .eq("created_by", data.user.id)
        .throwOnError();
      expect(count).toBe(0);
      await entry.fill("");
      const dictate = button(t.voice.dictate);
      await dictate.tap();
      await button(t.voice.download).tap();
      await expect(page.getByText(t.voice.downloadFailed)).toBeVisible();
      await capture(page, "download");
      await expect(button(t.voice.download)).toHaveCount(0);
      await dictate.tap();
      await button(t.voice.download).tap();
      await expect(page.getByText(t.voice.downloaded)).toBeVisible();
      await dictate.tap();
      await expect(page.getByText(t.voice.noMic)).toBeVisible();
      await capture(page, "mic");
      await page.unrouteAll({ behavior: "wait" });
      await page.getByLabel(t.quickAdd.label).fill("Atlas 2500");
      const picked = page.locator(".quick-dock:visible select");
      const expense = await local
        .from("categories")
        .select("id, lists!inner(owner_id)")
        .eq("lists.owner_id", data.user.id)
        .eq("kind", "expense")
        .limit(1)
        .single()
        .throwOnError();
      if (lang === "es") await picked.selectOption(expense.data.id);
      // El servidor guarda pero se pierde la primera respuesta. El segundo
      // envío lleva exactamente la misma acción e identificador.
      let replayed = false;
      let offline = true;
      await page.route(`**/${lang}**`, async (route) => {
        const request = route.request();
        if (
          !offline ||
          request.method() !== "POST" ||
          !request.postData()?.includes("Atlas")
        )
          return route.fallback();
        if (!replayed) {
          await route.fetch();
          replayed = true;
        }
        await route.fulfill({
          status: 503,
          contentType: "text/plain",
          body: "Service unavailable",
        });
      });
      await button(t.quickAdd.save).tap();
      await expect(entry).toHaveValue("Atlas 2500");
      await expect(
        page.locator(".quick-dock:visible [role=alert]"),
      ).toBeVisible();
      if (lang === "es") await expect(picked).toHaveValue(expense.data.id);
      offline = false;
      await button(t.quickAdd.save).tap();
      const row = page.getByRole("button", { name: /Atlas/i });
      await expect(row).toBeEnabled();
      expect(replayed).toBe(true);
      const { data: savedRows, count: afterRetry } = await local
        .from("transactions")
        .select("category_id", { count: "exact" })
        .eq("created_by", data.user.id)
        .throwOnError();
      expect(afterRetry).toBe(1);
      if (lang === "es") expect(savedRows[0].category_id).toBe(expense.data.id);
      await page.goto(`/${lang}/transactions`);
      await expect(row).toContainText("−");
      await button(t.transactionForm.addButton).tap();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel(t.transactionForm.amount).fill("12500");
      await dialog.getByLabel(t.transactionForm.note).fill("Luna");
      await dialog.locator('button[type="submit"]').tap();
      await expect(dialog).toBeHidden();
      const uncategorized = page.getByRole("button", { name: /Luna/ });
      await expect(uncategorized).toContainText("−");
      await uncategorized.tap();
      const kind = dialog.getByRole("combobox", { name: t.categories.type });
      await expect(kind).toHaveValue("expense");
      await kind.selectOption("income");
      await dialog.getByLabel(t.transactionForm.amount).fill("25");
      await capture(page, "edit");
      await dialog.getByRole("button", { name: t.common.saveChanges }).tap();
      await expect(dialog).toBeHidden();
      await page.reload();
      await expect(uncategorized).toContainText(
        lang === "es" ? /\+\$\s*25/ : /\+COP\s*25/,
      );
      await capture(page, "transactions");
      await uncategorized.tap();
      await expect(kind).toHaveValue("income");
      await expect(
        dialog.getByRole("combobox", { name: t.transactionForm.category }),
      ).toHaveValue("");
      await dialog.getByLabel(t.transactionForm.note).fill("Luna edit");
      await dialog.getByRole("button", { name: t.common.saveChanges }).tap();
      await expect(dialog).toBeHidden();
      const edited = page.getByRole("button", { name: /Luna edit/ });
      const positive = lang === "es" ? /\+\$\s*25/ : /\+COP\s*25/;
      await expect(edited).toContainText(positive);
      await edited.tap();
      await dialog
        .getByRole("button", { name: t.transactionForm.delete })
        .tap();
      await expect(edited).toHaveCount(0);
      // La animación de salida puede acabar antes de que se confirme el borrado.
      const incomeCount = async () => {
        const { count } = await local
          .from("transactions")
          .select("id", { head: true, count: "exact" })
          .eq("created_by", data.user.id)
          .eq("note", "Luna edit")
          .eq("kind", "income")
          .eq("amount", 25)
          .throwOnError();
        return count;
      };
      await expect.poll(incomeCount).toBe(0);
      await button(t.common.undo).tap();
      await expect.poll(incomeCount).toBe(1);
      await expect(edited).toContainText(positive);
      await page.goto(`/${lang}`);
      await expect(edited).toContainText(positive);
      const csv = await page.request.get(`/${lang}/settings/export`);
      expect(csv.ok()).toBe(true);
      expect(await csv.text()).toContain(
        lang === "es"
          ? ";Luna edit;Sin categoría;Ingreso;25,00;COP;"
          : ",Luna edit,Uncategorized,Income,25.00,COP,",
      );
      // El registro se simula, la escritura de preferencias pasa por la app y RLS.
      await page.addInitScript(() => {
        // WebKit sin instalar la PWA puede omitir estas API por completo.
        if (!("PushManager" in window))
          Object.defineProperty(window, "PushManager", { value: class {} });
        if (!("Notification" in window))
          Object.defineProperty(window, "Notification", { value: class {} });
        Object.defineProperty(Notification, "permission", { value: "granted" });
        Object.defineProperty(navigator.serviceWorker, "getRegistration", {
          value: async () => ({
            pushManager: { getSubscription: async () => ({}) },
          }),
        });
      });
      await page.goto(`/${lang}/settings`);
      const tn = t.notifications;
      await expect(
        page.getByText(tn.enabled).or(page.getByText(tn.notConfigured)),
      ).toBeVisible();
      if (await page.getByText(tn.enabled).isVisible()) {
        const budget = page.getByRole("switch").filter({ hasText: tn.budget });
        await expect(budget).toBeChecked();
        await budget.tap();
        await expect
          .poll(async () => {
            const { data: profile } = await local
              .from("profiles")
              .select("notify_budget")
              .eq("id", data.user.id)
              .single()
              .throwOnError();
            return profile.notify_budget;
          })
          .toBe(false);
        await page.reload();
        await expect(budget).not.toBeChecked();
        await budget.scrollIntoViewIfNeeded();
        await capture(page, "push");
      }
    } finally {
      await local
        .from("lists")
        .delete()
        .eq("owner_id", data.user.id)
        .throwOnError();
      const result = await admin.deleteUser(data.user.id);
      if (result.error) throw result.error;
    }
  });
}

test("el despachador no acepta peticiones sin secreto", async ({ request }) => {
  const result = await request.post("/api/push/dispatch");
  expect(result.status()).toBe(401);
});
