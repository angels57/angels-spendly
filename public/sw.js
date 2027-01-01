// updateViaCache: none incluye este script en la comprobación de versión.
importScripts("/sw-shell.js");
const { assets, version } = self.shell;
const shellCache = "spendly-shell-" + version;
const paths = Object.keys(assets);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(shellCache);
      // addAll es atómico. No se activa una versión parcial ni mezclada.
      await cache.addAll(
        paths.map(
          (path) =>
            new Request(path, {
              cache: "no-store",
              credentials: "omit",
              redirect: "error",
              integrity: assets[path],
            }),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const key of await caches.keys()) {
        if (/^spendly-(static|shell)-/.test(key) && key !== shellCache)
          await caches.delete(key);
      }
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "prepare-shell") return;
  const port = event.ports[0];
  event.waitUntil(
    (async () => {
      const cache = await caches.open(shellCache);
      const keys = new Set(
        (await cache.keys()).map((req) => new URL(req.url).pathname),
      );
      port.postMessage(
        keys.has("/" + event.data.locale + "/offline") &&
          paths.every((path) => keys.has(path)),
      );
    })().catch(() => port.postMessage(false)),
  );
});

async function lookup(path) {
  const cache = await caches.open(shellCache);
  return cache.match(path, { ignoreVary: true });
}
// Solo elegir la ruta de arranque. La página vuelve a validar la sesión
// y su generación antes de mostrar datos. Nunca guardar HTML privado.
function hasLocalHome() {
  return new Promise((resolve) => {
    const open = indexedDB.open("monai-offline");
    open.onupgradeneeded = () => open.transaction.abort();
    open.onerror = open.onblocked = () => resolve(false);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const read = db
          .transaction("control")
          .objectStore("control")
          .get("session");
        read.onsuccess = () => resolve(Boolean(read.result?.value?.active));
        read.onerror = () => resolve(false);
      } catch {
        resolve(false);
      } finally {
        db.close();
      }
    };
  });
}

async function navigate(request, locale, home) {
  const local = () => lookup("/" + locale + "/offline").catch(() => undefined);
  if (self.navigator.onLine === false) {
    const cached = await local();
    if (cached) return cached;
  }
  let timer;
  try {
    const network = fetch(request);
    if (!home) return await network;
    // Next puede enviar el indicador de carga antes del resto del HTML.
    const complete = network.then(async (response) => {
      if (response.ok && !response.redirected)
        await response.clone().arrayBuffer();
      return response;
    });
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), 2000);
    });
    const response = await Promise.race([complete, deadline]);
    if (response) return response;
    const fallback = await Promise.race([
      complete,
      hasLocalHome()
        .then((enabled) => enabled && local())
        .catch(() => false),
    ]);
    if (!fallback) return await network;
    if (fallback.url.endsWith("/offline"))
      console.warn("offline_navigation_timeout");
    return fallback;
  } catch {
    return (await local()) ?? Response.error();
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    request.headers.has("rsc") ||
    // Administración: siempre directa a la red, sin copia ni alternativa local.
    /^\/(es|en)\/admin(\/|$)/.test(url.pathname) ||
    url.pathname.startsWith("/api/") ||
    url.searchParams.has("_rsc")
  )
    return;
  if (request.mode === "navigate") {
    const prefix = url.pathname.split("/")[1];
    const locale =
      prefix === "es" || prefix === "en"
        ? prefix
        : self.navigator.language.startsWith("es")
          ? "es"
          : "en";
    const home =
      ["/", "/es", "/en", "/es/", "/en/"].includes(url.pathname) && !url.search;
    event.respondWith(navigate(request, locale, home));
  } else if (
    (!url.search ||
      (url.pathname.startsWith("/_next/static/") &&
        /^\?dpl=[\w-]+$/.test(url.search))) &&
    Object.hasOwn(assets, url.pathname) &&
    !url.pathname.endsWith("/offline")
  ) {
    event.respondWith(
      lookup(url.pathname).then((hit) => hit ?? fetch(request)),
    );
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    // Sin JSON válido: un aviso genérico (el navegador exige mostrar algo).
  }
  event.waitUntil(
    self.registration.showNotification(payload.title ?? "Spendly", {
      body: payload.body ?? "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag,
      data: { url: payload.url ?? "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/", self.location.origin)
    .href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      // Si la app ya está abierta, se reutiliza esa ventana.
      const open = windows.find((client) => "focus" in client);
      if (open) {
        await open.focus();
        if ("navigate" in open) await open.navigate(url);
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
