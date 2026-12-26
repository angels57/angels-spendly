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
