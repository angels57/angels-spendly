import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { generate } from "./offline-shell.mjs";

// El adaptador de Vercel define las rutas finales de los recursos.
// Calcular las huellas antes de entregárselos, conservando sus opciones.
const require = createRequire(import.meta.url);
const mod = await import(
  pathToFileURL(require.resolve(process.env.NEXT_ADAPTER_PATH)).href
);
const platform = mod.default ?? mod;

const adapter = {
  ...platform,
  async onBuildComplete(context) {
    generate(context);
    console.log("Offline shell generated before deployment packaging");
    return platform.onBuildComplete(context);
  },
};

export default adapter;
