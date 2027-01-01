import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { expect, test, webkit, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

type Account = {
  signIn: (page: Page) => Promise<void>;
  another: (page: Page) => Promise<Account>;
  seed: () => Promise<void>;
  snapshot: (page: Page) => Promise<{ loans: unknown[]; balanceCents: number }>;
  expenses: () => Promise<unknown>;
};
test.setTimeout(25000);
async function inSettings(
  page: Page,
  check: (account: Account) => Promise<void>,
) {
  await page.setViewportSize({ width: 390, height: 844 });
  const { API_URL, SERVICE_ROLE_KEY } = process.env;
  if (
    !API_URL ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(API_URL) ||
    !SERVICE_ROLE_KEY
  ) {
    throw new Error(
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
  const ids: string[] = [];
  async function login(target: Page): Promise<Account> {
    const email = `finance-${randomUUID()}@example.com`;
    const password = `Qa1!${randomUUID()}`;
    const { data, error } = await admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { locale: "es" },
    });
    if (error) throw error;
    ids.push(data.user.id);
    async function signIn(target: Page) {
      await target.goto("/es/login");
      await target.locator('[name="email"]').fill(email);
      await target.locator('[name="password"]').fill(password);
      await target.locator('button[type="submit"]').click();
      await expect(target).toHaveURL(/\/es\/?$/);
    }
    await signIn(target);
    const { data: list } = await local
      .from("lists")
      .select("id,currency")
      .eq("owner_id", data.user.id)
      .single()
      .throwOnError();
    const scope = {
      userId: data.user.id,
      listId: list.id,
      currency: list.currency,
    };
    return {
      signIn,
      another: login,
      async seed() {
        const occurred_on = await target.evaluate(() =>
          new Date().toLocaleDateString("sv-SE"),
        );
        await local
          .from("transactions")
          .insert({
            list_id: list.id,
            created_by: data.user.id,
            kind: "income",
            amount: 1000,
            currency: list.currency,
            occurred_on,
          })
          .throwOnError();
      },
      async expenses() {
        return (
          await local
            .from("transactions")
            .select("amount,source")
            .eq("list_id", list.id)
            .eq("kind", "expense")
            .throwOnError()
        ).data;
      },
      async snapshot(page) {
        return page.evaluate(async (scope) => {
          const response = await fetch("/api/offline/home", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scope, ids: [] }),
          });
          if (!response.ok) throw Error(String(response.status));
          return response.json();
        }, scope);
      },
    };
  }
  try {
    const account = await login(page);
    await page.goto("/es/settings");
    await check(account);
  } finally {
    for (const id of ids) {
      await local.from("lists").delete().eq("owner_id", id).throwOnError();
      const { error } = await admin.deleteUser(id);
      if (error) throw error;
    }
  }
}

async function enable(page: Page) {
  await page
    .getByRole("button", { name: "Usar sin conexión en este dispositivo" })
    .click({ timeout: 10000 });
  await expect(page.getByText("Listo sin conexión")).toBeVisible();
}

test("arranque en frío", async ({ page, context }) => {
  await inSettings(page, async () => {
    await enable(page);
    await page.close();
    await context.setOffline(true);
    const reopened = await context.newPage();
    await reopened.goto("/es");
    await expect(reopened.getByText("Sincronizar ahora")).toHaveCount(0);
    await queue(reopened).click();
    await expect(
      reopened
        .getByRole("dialog")
        .getByRole("button", { name: "Sincronizar ahora" }),
    ).toBeVisible();
    await reopened.keyboard.press("Escape");
    await expect(
      reopened.getByLabel("Nuevo gasto", { exact: true }),
    ).toBeVisible();
  });
});

test("abre la copia local con la red bloqueada y el navegador en línea", async ({
  page,
  context,
}) => {
  await inSettings(page, async (account) => {
    await account.seed();
    await enable(page);
    await page.close();
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    let intercepted = false;
    await context.route(
      (url) => url.pathname === "/",
      async (route) => {
        if (route.request().method() === "GET") intercepted = true;
        await blocked;
        await route.abort().catch(() => {});
      },
    );
    try {
      const next = await context.newPage();
      await next.goto("/", { timeout: 6000 });
      expect(intercepted).toBe(true);
      await expect(next.locator(".spend-main strong")).toContainText("1.000");
      await expect(input(next)).toBeEditable();
    } finally {
      release();
    }
  });
});

// Recargar con el service worker activo deja la página bajo su control.
async function controlled(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(
    true,
  );
}
for (const saved of [false, true])
  test(`se recupera sola si la red volvió antes de arrancar (${saved ? "con" : "sin"} copia local)`, async ({
    page,
    context,
  }) => {
    await inSettings(page, async () => {
      if (saved) await enable(page);
      await controlled(page);
      // Una navegación falla con el navegador ya en línea: no habrá «online».
      const path = saved ? "/es" : "/es/transactions";
      let failed = 0;
      await context.route(
        (url) => url.pathname === path,
        (route) => {
          failed++;
          return route.abort();
        },
        { times: 1 },
      );
      await page.goto(path);
      expect(failed).toBe(1);
      await expect(page.locator(".spendly-nav:visible")).toBeVisible();
    });
  });

test("espera a que la red responda de verdad antes de recargar", async ({
  page,
  context,
}) => {
  await inSettings(page, async () => {
    await controlled(page);
    await context.setOffline(true);
    await page.goto("/es/transactions");
    await expect(
      page.getByRole("heading", { name: "Sin conexión" }),
    ).toBeVisible();
    // El navegador avisa de que hay red antes de que funcione.
    let tries = 0;
    await context.route(
      (url) => url.pathname === "/es/transactions",
      (route) => (++tries <= 2 ? route.abort() : route.continue()),
    );
    await context.setOffline(false);
    await expect(page.locator(".spendly-nav:visible")).toBeVisible();
    expect(tries).toBeGreaterThan(2);
  });
});

test("si la página sigue fallando no recarga en bucle", async ({
  page,
  context,
}) => {
  await inSettings(page, async () => {
    await controlled(page);
    let opened = 0;
    await context.route(
      (url) => url.pathname === "/es/transactions",
      (route) => {
        // La comprobación de la página responde; abrirla, no.
        if (!route.request().serviceWorker()) return route.continue();
        opened++;
        return route.abort();
      },
    );
    await page.goto("/es/transactions");
    await expect(
      page.getByRole("heading", { name: "Sin conexión" }),
    ).toBeVisible();
    await page.waitForTimeout(3000);
    expect(opened).toBeLessThanOrEqual(2);
    await expect(
      page.getByRole("heading", { name: "Sin conexión" }),
    ).toBeVisible();
  });
});

test("al demorarse el almacenamiento permite reintentar sin red", async ({
  page,
  context,
}) => {
  await inSettings(page, async () => {
    await enable(page);
    await page.close();
    await context.setOffline(true);
    const next = await context.newPage();
    await next.addInitScript(() => {
      if (sessionStorage.getItem("storage-delay")) return;
      sessionStorage.setItem("storage-delay", "1");
      const open = indexedDB.open.bind(indexedDB);
      indexedDB.open = (...args) => {
        const req = open(...args);
        if (args[0] === "monai-offline")
          req.addEventListener("success", (e) => e.stopImmediatePropagation());
        return req;
      };
    });
    await next.goto("/");
    await expect(
      next.getByRole("status").filter({ hasText: "La lectura" }),
    ).toBeVisible();
    await next.getByRole("button", { name: "Reintentar" }).click();
    await expect(input(next)).toBeEditable();
  });
});

test("sin service worker no confirma la activación", async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, "serviceWorker");
  });
  await inSettings(page, async () => {
    await page
      .getByRole("button", { name: "Usar sin conexión en este dispositivo" })
      .click();
    await expect(
      page.getByText(/No se pudieron actualizar los datos locales/),
    ).toBeVisible();
    await expect(page.getByText("Listo sin conexión")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Borrar datos locales" }),
    ).toHaveCount(0);
  });
});

test("la sesión sobrevive a la pérdida de caché sin indicar disponibilidad", async ({
  page,
}) => {
  await inSettings(page, async () => {
    await enable(page);
    const removed = await page.evaluate(async () => {
      const keys = (await caches.keys()).filter((key) =>
        key.startsWith("spendly-shell-"),
      );
      return Promise.all(keys.map((key) => caches.delete(key)));
    });
    expect(removed).toContain(true);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Borrar datos locales" }),
    ).toBeVisible();
    await expect(
      page.getByText(/No se pudieron actualizar los datos locales/),
    ).toBeVisible();
    await expect(page.getByText("Listo sin conexión")).toHaveCount(0);
  });
});

const input = (p: Page) => p.getByLabel("Nuevo gasto", { exact: true });
const queue = (p: Page) =>
  p.locator("header").getByRole("button", { name: /Sincronización/ });
async function enter(page: Page, text: string) {
  await input(page).fill(text);
  await input(page).press("Enter");
  await expect(input(page)).toHaveValue("");
}
async function reopen(page: Page) {
  const context = page.context();
  await page.close();
  const next = await context.newPage();
  await next.goto("/es");
  return next;
}
async function totals(page: Page, count: number) {
  await expect(queue(page)).toContainText("· " + count);
  await expect(page.locator(".spend-main strong")).toContainText("1.200");
  await expect(page.locator(".spend-main p")).toContainText(/Gastos.*100$/);
  await expect(page.getByText(/^Debo · .*300$/)).toBeVisible();
}
for (const browserName of ["chromium", "webkit"] as const) {
  test(
    browserName + " recupera y concilia tres movimientos",
    async ({ browser, baseURL }) => {
      const engine = browserName === "webkit" ? await webkit.launch() : browser;
      const context = await engine.newContext({
        baseURL,
        locale: "es-CO",
        viewport: { width: 390, height: 844 },
      });
      try {
        const page = await context.newPage();
        await inSettings(page, async (account) => {
          await account.seed();
          await enable(page);
          await context.setOffline(true);
          const first = await reopen(page);
          await expect(queue(first)).toContainText("· 0");
          await enter(first, "mercado 100");
          await enter(first, "Juan me prestó 500 hasta mañana");
          await expect(queue(first)).toContainText("· 2");
          await enter(first, "Le devolví 200 a Juan");
          await totals(first, 3);
          const second = await reopen(first);
          await totals(second, 3);
          await context.setOffline(false);
          await expect(queue(second)).toContainText("· 0");
          await expect(
            second.locator(".balance-trigger:visible"),
          ).toContainText("1.200");
          expect(await account.expenses()).toEqual([
            { amount: 100, source: "text" },
          ]);
          const base = await account.snapshot(second);
          expect(base.balanceCents).toBe(120000);
          expect(base.loans).toMatchObject([
            { principal: 50000, payments: [{ cents: 20000 }] },
          ]);
          await context.setOffline(true);
          await totals(await reopen(second), 0);
        });
      } finally {
        await context.close();
        if (engine !== browser) await engine.close();
      }
    },
  );
}

async function home(page: Page) {
  await enable(page);
  await page.goto("/es");
  await expect(queue(page)).toContainText("· 0");
}

test("un segundo dispositivo liquida antes de enviar el abono", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  await inSettings(page, async (account) => {
    await account.seed();
    await home(page);
    await enter(page, "Juan me prestó 500 hasta mañana");
    await expect
      .poll(async () => (await account.snapshot(page)).balanceCents)
      .toBe(150000);
    await expect(queue(page)).toContainText("· 0");
    await context.setOffline(true);
    await enter(page, "Le devolví 200 a Juan");
    await expect(queue(page)).toContainText("· 1");
    const other = await browser.newPage({ baseURL });
    try {
      await account.signIn(other);
      await other.goto("/es/plan/credits");
      await other.getByRole("button", { name: "Pagar", exact: true }).click();
      await other
        .getByRole("dialog")
        .getByRole("button", { name: /Pagar/ })
        .click();
      await expect(
        other.getByRole("button", { name: "Pagar", exact: true }),
      ).toHaveCount(0);
      await other.goto("/es");
      await expect(other.locator(".balance-trigger:visible")).toContainText(
        "1.000",
      );
    } finally {
      await other.close();
    }
    await context.setOffline(false);
    await expect(queue(page)).toContainText("Requiere revisión");
    await expect(page.locator(".balance-trigger:visible")).toContainText(
      "1.000",
    );
    expect(await account.snapshot(page)).toMatchObject({
      balanceCents: 100000,
      loans: [{ payments: [{ cents: 50000 }] }],
    });
  });
});

test("sin espacio conserva el texto y evita la confirmación", async ({
  page,
  context,
}) => {
  await inSettings(page, async () => {
    await home(page);
    await context.setOffline(true);
    await page.evaluate(() => {
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (...args) {
        if (this.name === "outbox")
          throw new DOMException("full", "QuotaExceededError");
        return add.apply(this, args);
      };
    });
    await input(page).fill("mercado 100");
    await input(page).press("Enter");
    await expect(page.getByText(/No se pudo guardar/)).toBeVisible();
    await expect(input(page)).toHaveValue("mercado 100");
    await expect(queue(page)).toContainText("· 0");
    await expect(page.getByText("Guardado en este dispositivo")).toHaveCount(0);
  });
});

test("dos pestañas permiten cancelar o descartar antes de salir", async ({
  page,
  context,
}) => {
  await inSettings(page, async (account) => {
    await account.seed();
    await enable(page);
    const tab = await context.newPage();
    await tab.goto("/es");
    await expect(queue(tab)).toContainText("· 0");
    await expect(tab.locator(".ledger-row").first()).toBeVisible();
    await context.setOffline(true);
    await enter(tab, "mercado 100");
    await expect(queue(tab)).toContainText("· 1");
    await expect(page.locator("#list-currency")).toBeDisabled();
    await expect(page.getByText(/Sincroniza o resuelve/)).toBeVisible();
    const logout = page.getByRole("button", { name: "Cerrar sesión" });
    await logout.click();
    await expect(page.getByText(/Movimientos pendientes.*1/)).toBeVisible();
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(queue(tab)).toContainText("· 1");
    await logout.click();
    await context.route("**/api/offline**", (route) => route.abort());
    await context.setOffline(false);
    await page
      .getByRole("button", { name: "Descartar pendientes y salir" })
      .click();
    await expect(page).toHaveURL(/login/);
    await expect(tab.getByText(/Sesión bloqueada/)).toBeVisible();
    await expect(tab.locator(".ledger-row")).toHaveCount(0);
    await expect(input(tab)).toHaveCount(0);
    await expect(queue(tab)).toHaveCount(0);
    expect(await account.expenses()).toEqual([]);
    await context.setOffline(true);
    const locked = await reopen(tab);
    await expect(locked.getByText(/Para abrir .*inicia sesión/)).toBeVisible();
  });
});

test("la sesión caducada reserva la cola para su titular", async ({
  page,
  context,
}) => {
  await inSettings(page, async (account) => {
    await home(page);
    const settings = await context.newPage();
    await settings.goto("/es/settings");
    await expect(settings.getByText("Borrar datos locales")).toBeVisible();
    const activation = settings.getByRole("button", {
      name: "Usar sin conexión en este dispositivo",
    });
    await context.setOffline(true);
    await enter(page, "mercado 100");
    await expect(queue(page)).toContainText("· 1");
    await context.clearCookies();
    // La primera respuesta puede llegar a Inicio o a la pestaña de Ajustes.
    const expired = context.waitForEvent(
      "response",
      (r) => r.url().includes("/api/offline") && r.status() === 401,
    );
    await context.setOffline(false);
    await expired;
    await expect(page.getByText(/Sesión bloqueada/)).toBeVisible();
    await expect(input(page)).toHaveCount(0);
    await expect(queue(page)).toHaveCount(0);
    await expect(settings.getByText("Borrar datos locales")).toHaveCount(0);
    await expect(activation).toHaveCount(0);
    const other = await account.another(page);
    await expect(page.locator(".balance-trigger:visible")).toBeVisible();
    await expect(
      page.locator(".ledger-row").filter({ hasText: /mercado/i }),
    ).toHaveCount(0);
    await expect(queue(page)).toHaveCount(0);
    await settings.bringToFront();
    await expect(settings).toHaveURL(/settings/);
    await expect(activation).toHaveCount(0);
    await expect(settings.getByText("Borrar datos locales")).toHaveCount(0);
    await settings.close();
    await context.setOffline(true);
    const locked = await reopen(page);
    await expect(locked.getByText(/Para abrir .*inicia sesión/)).toBeVisible();
    expect(await other.expenses()).toEqual([]);
    expect(await account.expenses()).toEqual([]);
    await locked.close();
    await context.clearCookies();
    await context.setOffline(false);
    const restored = await context.newPage();
    await account.signIn(restored);
    await expect(queue(restored)).toContainText("· 0");
    expect(await account.expenses()).toEqual([{ amount: 100, source: "text" }]);
  });
});

test("sin IndexedDB conserva la entrada en línea y el cierre", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { value: undefined });
  });
  await inSettings(page, async (account) => {
    await page.goto("/es");
    await expect(input(page)).toBeEditable();
    await enter(page, "mercado 100");
    await expect(page.locator(".balance-trigger:visible")).toContainText("100");
    await expect(queue(page)).toHaveCount(0);
    expect(await account.expenses()).toEqual([{ amount: 100, source: "text" }]);
    await page.goto("/es/settings");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/login/);
  });
});

test("Movimientos mantiene el gasto manual al sincronizar", async ({
  page,
  context,
}) => {
  await inSettings(page, async (account) => {
    await enable(page);
    await page.goto("/es/transactions");
    await expect(
      page.getByRole("button", { name: "Añadir movimiento" }),
    ).toBeEnabled();
    await context.setOffline(true);
    await page.getByRole("button", { name: "Añadir movimiento" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Monto").fill("100");
    await form.getByLabel("Nota").fill("Farmacia local");
    await form.getByRole("button", { name: "Añadir", exact: true }).click();
    const row = page
      .locator(".ledger-row")
      .filter({ hasText: "Farmacia local" });
    await expect(row).toHaveAttribute("aria-busy", "true");
    await context.setOffline(false);
    await expect(row).toBeEnabled();
    await expect(row).toHaveCount(1);
    expect(await account.expenses()).toEqual([
      { amount: 100, source: "manual" },
    ]);
  });
});

test("solo guarda recursos públicos y conserva el inicio si falla la actualización", async ({
  page,
  context,
}) => {
  await inSettings(page, async (account) => {
    await account.seed();
    await home(page);
    await account.snapshot(page);
    const paths = await page.evaluate(async () => {
      const result: string[] = [];
      for (const key of await caches.keys()) {
        const cache = await caches.open(key);
        for (const request of await cache.keys()) {
          const url = new URL(request.url);
          const response = await cache.match(request, { ignoreVary: true });
          if (
            url.origin !== location.origin ||
            url.search ||
            request.headers.has("authorization") ||
            !response?.ok ||
            response.url !== request.url ||
            /private/i.test(response.headers.get("cache-control") ?? "")
          )
            throw Error("Recurso privado o inesperado");
          result.push(url.pathname);
        }
      }
      return result;
    });
    expect(paths).toContain("/es/offline");
    for (const path of paths)
      expect(path).toMatch(
        /^\/(?:_next\/static\/|icons\/|tinyasr\/(?:worker|capture)\.js$|manifest\.webmanifest$|(?:en|es)\/offline$)/,
      );
    await context.setOffline(true);
    const failed = await page.evaluate(async () => {
      try {
        await navigator.serviceWorker.register("/sw.js?update=offline", {
          updateViaCache: "none",
        });
        return false;
      } catch {
        return (
          (await navigator.serviceWorker.ready).active?.state === "activated"
        );
      }
    });
    expect(failed).toBe(true);
    await page.reload();
    await expect(page.locator(".spend-main strong")).toContainText("1.000");
    await expect(input(page)).toBeEditable();
  });
});

test("una actualización parcial conserva la versión anterior al reabrir sin red", async ({
  page,
  context,
}) => {
  const worker = await readFile("public/sw.js", "utf8");
  const integrity = (body: string) =>
    "sha256-" + createHash("sha256").update(body).digest("base64");
  let version = 1;
  const downloaded: string[] = [];
  let failScript: () => void = () => {};
  const server = createServer(({ url }, res) => {
    res.setHeader("Cache-Control", "no-store");
    const html = `<main>Inicio ${version}</main><script src="/app.js"></script>`;
    const script = `document.querySelector("main").append(" · JS ${version}")`;
    if (url === "/es/offline") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(html, () => downloaded.push("html " + version));
      return;
    }
    if (url === "/") {
      res.setHeader("Content-Type", "text/html");
      res.end("QA");
      return;
    }
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    if (url === "/sw.js") res.end(worker);
    else if (url === "/sw-shell.js") {
      const assets = {
        "/es/offline": integrity(html),
        "/app.js": integrity(script),
      };
      res.end("self.shell = " + JSON.stringify({ version, assets }));
    } else if (url === "/app.js" && version === 1) res.end(script);
    else if (url === "/app.js") {
      downloaded.push("script solicitado");
      failScript = () => res.writeHead(404).end();
    } else res.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("Puerto local no disponible");
    const origin = "http://127.0.0.1:" + address.port;
    await page.goto(origin);
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("/sw.js", {
        updateViaCache: "none",
      });
      await navigator.serviceWorker.ready;
    });
    version = 2;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
    });
    await expect
      .poll(() => downloaded)
      .toEqual(expect.arrayContaining(["html 2", "script solicitado"]));
    await expect
      .poll(() =>
        page.evaluate(
          async () => (await navigator.serviceWorker.ready).installing?.state,
        ),
      )
      .toBe("installing");
    failScript();
    await expect
      .poll(() =>
        page.evaluate(
          async () => (await navigator.serviceWorker.ready).installing,
        ),
      )
      .toBeNull();
    expect(
      await page.evaluate(async () => {
        const cache = await caches.open("spendly-shell-2");
        return (await cache.keys()).length;
      }),
    ).toBe(0);
    await context.setOffline(true);
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(origin + "/es");
    await expect(reopened.locator("main")).toHaveText("Inicio 1 · JS 1");
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
