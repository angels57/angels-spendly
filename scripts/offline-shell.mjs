import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function cacheable(path) {
  // Webpack emite CSS separado y codifica [lang] en las rutas de la aplicación.
  if (
    /^\/_next\/static\/(?:css\/[\w-]+\.css|chunks\/app\/(?:%5Blang%5D\/)?(?:[\w()-]+\/)*[\w-]+\.js)$/.test(
      path,
    )
  )
    return true;
  return /^\/(?:tinyasr\/(?:worker|capture)\.js|es\/offline|en\/offline|manifest\.webmanifest|icons\/[\w-]+\.png|_next\/static\/(?:immutable\/)?(?:chunks\/[\w.-]+\.(?:js|css)|media\/[\w.-]+\.woff2))$/.test(
    path,
  );
}

const digest = (bytes) => createHash("sha256").update(bytes).digest("base64");

export function generate({
  projectDir = process.cwd(),
  distDir = ".next",
  outputs,
} = {}) {
  const dist = resolve(projectDir, distDir);
  const files = {
    "/es/offline": resolve(dist, "server/app/es/offline.html"),
    "/en/offline": resolve(dist, "server/app/en/offline.html"),
    "/manifest.webmanifest": resolve(
      dist,
      "server/app/manifest.webmanifest.body",
    ),
  };
  // Incluye también los chunks diferidos, sin depender del formato interno
  // del grafo de Turbopack. No se incluye el modelo opcional de dictado.
  if (process.env.NEXT_PUBLIC_TINYASR_PILOT !== "0") {
    for (const script of ["worker", "capture"]) {
      const url = "/tinyasr/" + script + ".js";
      files[url] = resolve(projectDir, "public" + url);
    }
  }
  if (outputs) {
    for (const url of Object.keys(files)) {
      const page = outputs.prerenders.find((item) => item.pathname === url);
      const asset = outputs.staticFiles.find((item) => item.pathname === url);
      files[url] = page?.fallback?.filePath ?? asset?.filePath ?? files[url];
      console.log("Offline asset", url, files[url]);
    }
    console.log(
      "Offline chunks",
      outputs.staticFiles
        .filter((item) => item.pathname.endsWith(".js"))
        .slice(0, 2)
        .map((item) => item.pathname),
    );
    for (const { pathname, filePath } of outputs.staticFiles) {
      if (pathname.startsWith("/_next/static/") && cacheable(pathname))
        files[pathname] = filePath;
    }
  } else {
    for (const name of readdirSync(resolve(dist, "static"), {
      recursive: true,
    }).sort()) {
      const url =
        "/_next/static/" + name.split("/").map(encodeURIComponent).join("/");
      if (cacheable(url)) files[url] = resolve(dist, "static", name);
    }
  }
  for (const name of readdirSync(resolve(projectDir, "public/icons")).sort()) {
    const url = "/icons/" + name;
    if (cacheable(url))
      files[url] = resolve(projectDir, "public", url.slice(1));
  }
  const assets = Object.fromEntries(
    Object.entries(files).map(([url, file]) => [
      url,
      "sha256-" + digest(readFileSync(file)),
    ]),
  );
  for (const locale of ["es", "en"]) {
    const html = readFileSync(files["/" + locale + "/offline"], "utf8");
    const urls = html.match(/\/_next\/static\/[\w.%()/+-]+/g) ?? [];
    if (
      !urls.some((url) => url.endsWith(".js")) ||
      urls.some((url) => !assets[url])
    )
      throw new Error(
        "Incomplete offline assets: " +
          urls
            .filter((url) => !assets[url])
            .slice(0, 3)
            .join(", "),
      );
  }
  const version = digest(JSON.stringify(assets));
  writeFileSync(
    resolve(projectDir, "public/sw-shell.js"),
    "self.shell = " + JSON.stringify({ version, assets }) + ";\n",
  );
}
if (
  !process.env.NEXT_ADAPTER_PATH &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
)
  generate();
