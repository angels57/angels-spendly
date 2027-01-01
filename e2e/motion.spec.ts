import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

/** Names the pseudo-elements each view transition animates. */
async function record(page: Page) {
  await page.addInitScript(() => {
    const log: string[] = [];
    Object.assign(window, { motionLog: log });
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((options: ViewTransitionUpdateCallback) => {
      const transition = start(options);
      transition.ready.then(
        () =>
          log.push(
            ...document.getAnimations().flatMap((a) => {
              const effect = a.effect as KeyframeEffect;
              const name = effect.pseudoElement;
              if (!name?.startsWith("::view-transition")) return [];
              const shift = effect
                .getKeyframes()
                .some(
                  (k) =>
                    k.translate &&
                    !/^0(px)?( 0(px)?)?$|none/.test(String(k.translate)),
                );
              return [name + (shift ? " moves" : "")];
            }),
          ),
        () => {},
      );
      return transition;
    }) as typeof document.startViewTransition;
  });
}
const log = (page: Page) =>
  page.evaluate(() => (window as unknown as { motionLog: string[] }).motionLog);

test("la tarjeta viaja, las páginas tienen dirección y se respeta el movimiento reducido", async ({
  page,
}) => {
  const { API_URL, SERVICE_ROLE_KEY } = process.env;
  if (
    !API_URL ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(API_URL) ||
    !SERVICE_ROLE_KEY
  )
    throw new Error("Se requiere Supabase local");
  const admin = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const email = `finance-${randomUUID()}@example.com`;
  const password = `Qa1!${randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { locale: "es" },
  });
  if (error) throw error;
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await record(page);
    await page.goto("/es/login");
    await page.locator('[name="email"]').fill(email);
    await page.locator('[name="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/es\/?$/);
    for (const reduced of [false, true]) {
      await page.emulateMedia({
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      await page.goto("/es");
      await expect(page.locator(".spend-card:visible")).toBeVisible();
      await page.getByRole("link", { name: "Mes anterior" }).click();
      await expect(page).toHaveURL(/month=/);
      await expect
        .poll(async () => (await log(page)).join())
        .toContain("violet-card");
      await page.goto("/es/plan");
      await page.locator(".plan-links a[href$=tasks]:visible").click();
      await expect(page).toHaveURL(/tasks$/);
      await expect
        .poll(async () => (await log(page)).length)
        .toBeGreaterThan(0);
      expect((await log(page)).some((x) => x.endsWith("moves"))).toBe(!reduced);
    }
  } finally {
    await admin.from("lists").delete().eq("owner_id", data.user.id);
    await admin.auth.admin.deleteUser(data.user.id);
  }
});
