import { expect, test } from "@playwright/test";
import { en } from "../src/i18n/dictionaries/en";
import { es } from "../src/i18n/dictionaries/es";

test.use({ viewport: { width: 320, height: 568 } });

for (const [lang, { auth, errors }] of Object.entries({ es, en })) {
  test(`acceso con teclado y correo compartido en ${lang}`, async ({
    page,
  }) => {
    await page.goto(`/${lang}/login`);
    await page.addStyleTag({ content: "html { font-size: 125% }" });
    const email = page.locator("#email");
    const password = page.locator("#password");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await email.fill("demo@example.test");
    for (const [origin, heading, back] of [
      [auth.noAccount, auth.signupTitle, auth.haveAccount],
      [auth.forgot, auth.forgot, auth.backToPassword],
      [auth.magicLink, auth.magicLink, auth.backToPassword],
    ]) {
      await password.fill("example123");
      await button(auth.showPassword).press("Enter");
      await expect(password).toHaveAttribute("type", "text");
      await button(auth.hidePassword).press("Enter");
      await expect(password).toHaveAttribute("type", "password");
      await button(origin).press("Enter");
      await expect(page.getByRole("heading", { name: heading })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(email).toBeFocused();
      await expect(email).toHaveValue("demo@example.test");
      if (origin === auth.noAccount) {
        await expect(password).toHaveValue("");
        await expect(password).toHaveAccessibleDescription(auth.passwordHelp);
        await password.fill("another123");
      } else {
        await expect(password).toHaveCount(0);
        await expect(
          page.getByText(
            origin === auth.forgot ? auth.resetHint : auth.linkHint,
          ),
        ).toBeVisible();
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      await button(back).press("Enter");
      await expect(button(origin)).toBeFocused();
      await expect(email).toHaveValue("demo@example.test");
      await expect(password).toHaveValue("");
    }
  });

  test(`enlace caducado y error de correo en ${lang}`, async ({ page }) => {
    await page.goto(`/${lang}/login?error=link`);
    await expect(page.locator("form").getByRole("alert")).toHaveText(
      auth.linkExpired,
    );
    const linkTitle = page.getByRole("heading", { name: auth.magicLink });
    // El HTML inicial puede aparecer antes de que React active los botones.
    await expect(async () => {
      if (!(await linkTitle.isVisible())) {
        await page
          .getByRole("button", { name: auth.anotherLink })
          .press("Enter", { timeout: 1000 });
      }
      await expect(linkTitle).toBeFocused({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await page.locator("#email").fill("test@localhost");
    const submit = page.locator("button[type=submit]");
    const gate = Promise.withResolvers<void>();
    await page.route("**/login*", async (route) => {
      if (route.request().method() === "POST") await gate.promise;
      await route.continue();
    });
    try {
      await submit.press("Enter");
      await expect(submit).toBeDisabled();
    } finally {
      gate.resolve();
    }
    await expect(page.locator("form").getByRole("alert")).toHaveText(
      errors.invalid_email,
    );
    await expect(submit).toBeEnabled();
  });
}
