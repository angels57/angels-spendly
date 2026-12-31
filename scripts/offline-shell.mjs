import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function cacheable(path) {
  return /^\/(?:es\/offline|en\/offline|manifest\.webmanifest|icons\/[\w-]+\.png|_next\/static\/(?:chunks\/[\w.-]+\.(?:js|css)|media\/[\w.-]+\.woff2))$/.test(
    path,
  );
}

const digest = (bytes) => createHash("sha256").update(bytes).digest("base64");

function generate() {
  const files = {
    "/es/offline": ".next/server/app/es/offline.html",
    "/en/offline": ".next/server/app/en/offline.html",
    "/manifest.webmanifest": ".next/server/app/manifest.webmanifest.body",
  };
  // Incluye también los chunks diferidos, sin depender del formato interno
  // del grafo de Turbopack. No se incluye el modelo opcional de dictado.
  for (const [prefix, dir] of [
    ["/_next/static/chunks", ".next/static/chunks"],
    ["/_next/static/media", ".next/static/media"],
    ["/icons", "public/icons"],
  ]) {
    for (const name of readdirSync(dir).sort()) {
      const url = prefix + "/" + name;
      if (cacheable(url)) files[url] = dir + "/" + name;
    }
  }
  const assets = Object.fromEntries(
    Object.entries(files).map(([url, file]) => [
      url,
      "sha256-" + digest(readFileSync(file)),
    ]),
  );
  for (const locale of ["es", "en"]) {
    const html = readFileSync(files["/" + locale + "/offline"], "utf8");
    const urls = html.match(/\/_next\/static\/[\w./-]+/g) ?? [];
    if (
      !urls.some((url) => url.endsWith(".js")) ||
      urls.some((url) => !assets[url])
    )
      throw new Error("Incomplete offline assets");
  }
  const version = digest(JSON.stringify(assets));
  writeFileSync(
    "public/sw-shell.js",
    "self.shell = " + JSON.stringify({ version, assets }) + ";\n",
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  generate();
