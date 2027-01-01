import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { EventV1 } from "../src/lib/analytics/schema";

/** Las tablas de analítica no se exponen por la API: se leen por SQL local. */
export function sql<T = Record<string, unknown>>(query: string): T[] {
  const out = execFileSync(
    "npx",
    ["supabase", "db", "query", "--local", "-o", "json", query],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  return JSON.parse(out).rows;
}

export type Account = { id: string; signIn: (page: Page) => Promise<void> };

/** Cuentas desechables en Supabase local, borradas al terminar. */
export async function withAccounts(
  count: number,
  run: (...accounts: Account[]) => Promise<void>,
) {
  const { API_URL, SERVICE_ROLE_KEY } = process.env;
  if (
    !API_URL ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(API_URL) ||
    !SERVICE_ROLE_KEY
  )
    throw new Error(
      "Se requieren API_URL local y SERVICE_ROLE_KEY de Supabase local",
    );
  const local = createClient(API_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const accounts: Account[] = [];
  try {
    for (let i = 0; i < count; i++) {
      const email = `analytics-${randomUUID()}@example.com`;
      const password = `Qa1!${randomUUID()}`;
      const { data, error } = await local.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { locale: "es" },
      });
      if (error) throw error;
      accounts.push({
        id: data.user.id,
        async signIn(page) {
          await page.goto("/es/login");
          await page.locator('[name="email"]').fill(email);
          await page.locator('[name="password"]').fill(password);
          await page.locator('button[type="submit"]').click();
          await expect(page).toHaveURL(/\/es\/?$/);
        },
      });
    }
    await run(...accounts);
  } finally {
    for (const { id } of accounts) {
      await local.from("lists").delete().eq("owner_id", id);
      await local.auth.admin.deleteUser(id);
    }
  }
}

/** Cada evento que el navegador intenta enviar, tal cual. */
export function watch(page: Page) {
  const events: EventV1[] = [];
  page.context().on("request", (request) => {
    if (request.url().endsWith("/api/analytics/events"))
      for (const event of JSON.parse(request.postData() ?? "{}").events)
        // Un envío cortado por una recarga se repite con el mismo id.
        if (!events.some(({ id }) => id === event.id)) events.push(event);
  });
  return events;
}

export const consent = (page: Page) =>
  page.getByRole("checkbox", { name: "Compartir datos de uso" });

export async function optIn(page: Page) {
  await page.goto("/es/settings");
  // La de otra cuenta en esta pestaña haría terminar antes la espera final.
  await page.evaluate(() =>
    sessionStorage.removeItem("monai:analytics-session"),
  );
  await consent(page).check();
  // Hasta que el servidor lo confirma no se captura nada.
  await page.waitForFunction(() =>
    Object.keys(localStorage).some(
      (key) =>
        key.startsWith("monai:analytics:") &&
        JSON.parse(localStorage.getItem(key)!).enabled,
    ),
  );
  await expect(consent(page)).toBeEnabled();
  // El observador escribe su sesión al empezar.
  await page.waitForFunction(() =>
    sessionStorage.getItem("monai:analytics-session"),
  );
}

/** Ocultar la página fuerza el envío, como al cambiar de aplicación. */
export async function flush(page: Page) {
  await page.evaluate(() => {
    for (const state of ["hidden", "visible"]) {
      Object.defineProperty(document, "visibilityState", {
        value: state,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }
  });
}

export const actions = (events: EventV1[], kind?: EventV1["kind"]) =>
  events.filter((e) => !kind || e.kind === kind).map((e) => e.action);

export const grantAdmin = (id: string) =>
  sql(`insert into private.analytics_admins values('${id}') returning user_id`);

/**
 * Sesiones sintéticas de otra cuenta, con una versión propia para no
 * mezclarse con datos locales. Cada lista son las acciones en orden.
 */
export function seedSessions(
  owner: string,
  release: string,
  sessions: string[][],
) {
  const rows = sessions.flatMap((steps, n) =>
    steps.map((step, seq) => {
      const [action, target] = step.split(":");
      const kind =
        action === "view"
          ? "page_view"
          : /^(nav_|other)/.test(action)
            ? "click"
            : /^(rage_|dead_|error_)/.test(action)
              ? "signal"
              : "flow";
      return `('${owner}',gen_random_uuid(),md5('${owner}${n}')::uuid,gen_random_uuid(),${seq},now()-interval '40 minutes'+${n}*interval '1 minute'+${seq}*interval '1 second','/','${kind}','${action}','${release}','es','mobile',${target ? `'${target}'` : "null"})`;
    }),
  );
  sql(
    `insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device,target) values ${rows.join(",")} returning seq`,
  );
}

/** Tres sesiones del criterio de aceptación del plan. */
export const ACCEPTANCE = [
  ["view", "add_open", "voice_start", "voice_success", "save_success"],
  [
    "view",
    "add_open",
    ...Array(3).fill(["voice_start", "voice_failed"]).flat(),
    "manual_start",
    "save_success",
  ],
  ["view", "add_open", "manual_start", "save_pending"],
];

export const release = () =>
  `9.${Math.floor(Math.random() * 9999)}.${Math.floor(Math.random() * 9999)}`;

/** El micrófono falla siempre, sin descargar el modelo. */
export async function breakVoice(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await page.route("**/tinyasr/**", (route) => route.abort());
  await page.route("https://huggingface.co/**", (route) => route.abort());
}

export async function failVoice(page: Page, events: EventV1[], times: number) {
  const failures = () =>
    actions(events, "flow").filter((a) => a === "voice_failed").length;
  for (let i = 0; i < times; i++) {
    const before = failures();
    await page.locator('[data-action="voice_toggle"]:visible').click();
    await expect
      .poll(async () => {
        await flush(page);
        return failures();
      })
      .toBe(before + 1);
  }
}

/** Carga una página y espera a que el observador anote la visita. */
export async function visit(page: Page, url: string) {
  const seq = () =>
    page.evaluate(
      () =>
        JSON.parse(sessionStorage.getItem("monai:analytics-session") ?? "{}")
          .seq ?? 0,
    );
  const before = await seq();
  await page.goto(url);
  // Salir de la anterior suma como mucho un evento (tiempo visible).
  await expect.poll(seq).toBeGreaterThan(before + 1);
}
