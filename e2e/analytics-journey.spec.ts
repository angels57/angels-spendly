import { expect, test } from "@playwright/test";
import {
  actions,
  breakVoice,
  failVoice,
  flush,
  optIn,
  visit,
  watch,
  withAccounts,
} from "./analytics-support";

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });

test("tres dictados sin permiso de micrófono y guardado manual", async ({
  page,
}) => {
  await breakVoice(page);
  await withAccounts(1, async (account) => {
    const sent = watch(page);
    await account.signIn(page);
    await optIn(page);
    await page.locator('.spendly-nav [data-action="nav_home"]').click();
    await expect(page).toHaveURL(/\/es\/?$/);
    await failVoice(page, sent, 3);
    const entry = page.getByLabel("Nuevo gasto", { exact: true });
    await entry.fill("taxi 18 mil");
    await entry.press("Enter");
    await expect(entry).toHaveValue("");
    await expect
      .poll(async () => {
        await flush(page);
        return actions(sent, "flow");
      })
      .toEqual([
        "add_open",
        ...Array(3).fill(["voice_start", "voice_failed"]).flat(),
        "manual_start",
        "save_success",
      ]);
    expect(JSON.stringify(sent)).not.toMatch(/taxi|18000|1800000/i);
  });
});

test("el formulario manual informa apertura y resultado", async ({ page }) => {
  await withAccounts(1, async (account) => {
    const sent = watch(page);
    await account.signIn(page);
    await optIn(page);
    await visit(page, "/es/transactions");
    await page.locator('[data-action="add_open"]:visible').click();
    await page.getByLabel("Monto").fill("5000");
    await page.locator('[data-action="save_submit"]:visible').last().click();
    await expect
      .poll(async () => {
        await flush(page);
        return actions(sent, "flow");
      })
      .toEqual(["add_open", "manual_start", "save_success"]);
  });
});
