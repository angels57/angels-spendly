# Versiones de Spendly

Ajustes muestra la versión incluida en el código de la pestaña abierta. Al entrar en Ajustes o pulsar «Buscar actualizaciones», la app consulta `/api/version` sin usar la caché del navegador. Si recibe una versión posterior, ofrece recargar la app. La actualización requiere conexión y una publicación en el mismo dominio.

## Publicar una versión

1. Elige el siguiente número. Por ejemplo, después de 0.2.0 usa 0.2.1 para una corrección o 0.3.0 para una función nueva.
2. Ejecuta `npm version patch --no-git-tag-version` o `npm version minor --no-git-tag-version` para sincronizar package.json y package-lock.json.
3. Añade al inicio de `src/lib/releases.ts` el número nuevo y un resumen en español e inglés. Conserva las entradas anteriores.
4. Ejecuta `npm test` y `npm run build`. La prueba de versiones comprueba el orden del historial y la coincidencia con package.json.
5. Tras publicar, comprueba que `/api/version` devuelve el número nuevo y que una pestaña anterior ofrece actualizar. Una publicación con el mismo número no activa el aviso.

El historial describe las publicaciones registradas en el proyecto. La app no registra en el servidor qué versiones abrió cada dispositivo.
