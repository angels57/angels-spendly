# Validación financiera

Se usó una instancia desechable de Supabase local con cuentas sintéticas y un servidor de producción local. El navegador comprueba el importe exportado después de eliminar una categoría. La prueba falló con 42.501 COP y pasó con los 42.500 COP originales.

| Entorno                          | Idioma  | Evidencia                                                                                                                                                                                                |
| -------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chromium de escritorio           | ES      | Alta, edición de nota, borrado y restauración de ingreso, eliminación de categoría, filtros, 21 páginas con 1.002 movimientos y fechas iguales, CSV completo y aislamiento de cuentas                    |
| Chromium de escritorio           | EN      | Descarga y verificación de la cabecera, tipo e importe del CSV                                                                                                                                           |
| Chromium móvil emulado 390 × 844 | ES      | Guardado sin red, reconexión y verificación de un solo movimiento en la base y el CSV                                                                                                                    |
| Chromium móvil emulado 390 × 844 | ES y EN | Error de carga y reintento del modelo simulado, permiso de micrófono denegado, alta escrita, edición sin categoría, preferencias de notificaciones persistentes y capturas sin desbordamiento horizontal |
| Safari en iPhone físico          | ES y EN | Pendiente                                                                                                                                                                                                |
| Chrome en Android físico         | ES y EN | Pendiente                                                                                                                                                                                                |

## Cómo repetir

Usar una base de prueba local con todas las migraciones aplicadas. Instalar Chromium con `npx playwright install chromium --only-shell`. Obtener los valores del entorno de prueba con `npx supabase status -o env`. Evitar copiar credenciales al repositorio.

1. Compilar con `npm run build` usando NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY locales. Ejecutar `npm run start -- -H 127.0.0.1 -p 3377`.
2. En otra terminal exportar API_URL y SERVICE_ROLE_KEY de esa misma instancia **solo para Playwright**. Ejecutar `npm run test:e2e`. Las cuentas aleatorias se eliminan al finalizar.
3. Ejecutar `npx supabase test db` para validar permisos, generación recurrente, presupuestos COP/USD y restauración de categorías.

## Pruebas físicas pendientes

Repetir en ambos idiomas y registrar versión de navegador y sistema, resultado y cualquier captura sin datos privados.

- [ ] Activar dictado con el modelo disponible y denegar el permiso. Comprobar el aviso y guardar manualmente.
- [ ] Simular modelo inaccesible. Comprobar el aviso, reintento y entrada escrita.
- [ ] Abrir la aplicación instalada, cortar la red, guardar una vez y reconectar sin cerrar. Comprobar un único registro tras recargar y exportar.

## Alcance de las simulaciones

Las pruebas de voz interceptan la carga de SpeechToText en el paquete de producción Turbopack. Si cambia el empaquetado, revisar la interceptación en `e2e/mobile.spec.ts`. La prueba simula la denegación de acceso al micrófono. No mide precisión de transcripción.

Para probar las preferencias, compilar e iniciar con un par VAPID temporal de prueba. Sin claves se comprueba el aviso de configuración pendiente. Con claves se simula una suscripción del navegador y se verifica la persistencia en la base aislada. Falta verificar en los dispositivos físicos una suscripción real, la recepción, la apertura y la baja. En iPhone usar la aplicación instalada en la pantalla de inicio.

La regresión de 25 COP pasó en ambos idiomas. Tras cambiar solo la nota, borrar y deshacer, el ingreso conservó el signo positivo en inicio, historial y CSV.

## Rediseño móvil del 26 de diciembre de 2026

Se probó una compilación local de producción de `ef0fe66` con las correcciones de acceso y resumen mensual. Se usaron cuentas sintéticas de Supabase local. Los informes por periodo en desarrollo quedan fuera de esta versión.

| Tamaño     | Español claro / oscuro                                                  | Inglés claro / oscuro                                                   |
| ---------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 320 × 568  | [Claro](spendly/es-light-320.png) · [Oscuro](spendly/es-dark-320.png)   | [Claro](spendly/en-light-320.png) · [Oscuro](spendly/en-dark-320.png)   |
| 390 × 844  | [Claro](spendly/es-light-390.png) · [Oscuro](spendly/es-dark-390.png)   | [Claro](spendly/en-light-390.png) · [Oscuro](spendly/en-dark-390.png)   |
| 430 × 932  | [Claro](spendly/es-light-430.png) · [Oscuro](spendly/es-dark-430.png)   | [Claro](spendly/en-light-430.png) · [Oscuro](spendly/en-dark-430.png)   |
| 1440 × 900 | [Claro](spendly/es-light-1440.png) · [Oscuro](spendly/es-dark-1440.png) | [Claro](spendly/en-light-1440.png) · [Oscuro](spendly/en-dark-1440.png) |

En las 16 capturas de Inicio con Chromium, el ancho desplazable del cuerpo, el contenedor principal y el contenido coincidió con el ancho visible de cada elemento. El [primer uso](spendly/vacio.png) ofrece un ejemplo editable. El [editor de quincena](spendly/editor.png) muestra el importe disponible y la fecha de cobro junto al presupuesto. Las cifras proceden de los movimientos de prueba y la interfaz omite la barra de estado simulada del render.

En 320 px el resumen pasa a dos filas cuando la moneda y los dígitos no caben juntos. La prueba de diseño verifica que cada cifra se lea en una sola línea. El recorrido de acceso comprueba la conservación del correo al cambiar de modo. Para verificar Deshacer, la prueba móvil confirma la eliminación y la restauración de un único ingreso en la base antes de regresar a Inicio.

La prueba de voz simula la descarga y la denegación del micrófono. Las preferencias se escriben en la base local con una suscripción simulada. Siguen pendientes las pruebas físicas anteriores y las sesiones de usabilidad con personas nuevas.

## Mi plan · 27 de diciembre de 2026

Compilación local sobre `84285f3`, con informes quincenales y datos sintéticos. Para repetir los recorridos se necesitan las migraciones locales, las variables anteriores y los navegadores de Playwright. Ejecutar por separado `npm run test:e2e -- --browser=chromium --workers=2` y `npm run test:e2e -- --browser=webkit --workers=2`.

- [Plan a 390 px](spendly/plan/es-light-390.png) muestra $125.000 para gustos. Del 27 al 30 de diciembre quedan cuatro días antes del cobro del 31. La estimación es de $31.250 diarios.
- El [simulador](spendly/plan/simulation.png) permite probar una compra de $50.000 y consultar los $75.000 restantes sin modificar los movimientos.
- La [comparación y los bolsillos](spendly/plan/bottom.png) separan el gasto de gustos del ahorro. Para comparar se usan las categorías actuales y la misma cantidad de días desde el inicio de cada quincena según el calendario vigente.
- Las [capturas de Plan](spendly/plan/) cubren 320, 390, 430 y 1440 px, en español e inglés y en ambos temas. Las 16 combinaciones en Chromium conservaron el ancho visible sin desplazamiento horizontal.
