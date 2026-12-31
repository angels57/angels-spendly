<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Versiones y bitácora de cambios

Cada entrega con cambios en la app debe llevar una versión nueva y una entrada en la bitácora antes de desplegar a producción.

- Usa versionado semántico. Incrementa el parche para correcciones, la versión menor para funcionalidades compatibles y la mayor para cambios incompatibles.
- Actualiza juntos `package.json`, la versión raíz y la del paquete principal en `package-lock.json` y la primera entrada de `src/lib/releases.ts`. Conserva el historial anterior.
- Escribe las novedades en español e inglés para quienes usan la app. Explica qué cambió y cómo activar las funciones opcionales.
- Antes de publicar, compara con la versión en producción y ejecuta `npx vitest run src/lib/releases.test.ts`. Tras el despliegue, verifica que `/api/version` devuelve la versión y las notas esperadas. Informa el número publicado al usuario.
