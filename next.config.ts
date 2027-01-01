import type { NextConfig } from "next";
import { version } from "./package.json";

const nextConfig: NextConfig = {
  ...(process.env.NEXT_ADAPTER_PATH && {
    adapterPath: require.resolve("./scripts/offline-adapter.mjs"),
  }),
  env: { NEXT_PUBLIC_APP_VERSION: version },
  cacheComponents: true,
  partialPrefetching: true,
  // runonweb (IA en el navegador) se publica como TypeScript sin compilar.
  transpilePackages: ["runonweb"],
  experimental: {
    // Detecta la pérdida de conexión (useOffline) y reintenta navegaciones
    // y Server Actions al volver: un gasto guardado offline no se pierde
    // mientras la app siga abierta.
    useOffline: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        // El service worker debe revisarse en cada carga para que las
        // actualizaciones lleguen enseguida.
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
