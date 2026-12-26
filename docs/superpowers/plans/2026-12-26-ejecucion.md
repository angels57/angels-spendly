# Ejecución de las mejoras financieras

Rama local `feature/integridad-financiera` basada en la copia local de main. Se integró el commit de notificaciones `9b2ffe4` de `origin/main`. El cierre mensual usa el tipo histórico de cada movimiento y las alertas identifican la moneda, la categoría, el umbral y el mes.

| Tarea   | Resultado                                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| T1 y T2 | Tipo persistente y regeneración de tipos. Deshacer movimientos y reglas usa funciones transaccionales en la quinta migración. |
| T3      | Agregados SQL y detalle paginado. Búsqueda literal y retorno a la primera página si se vacía la actual.                       |
| T4      | Instantáneas con token de un solo uso. Prueba de 1.001 asociaciones y control de acceso.                                      |
| T5      | Un presupuesto por moneda. Se ocultan y conservan los presupuestos mientras la categoría sea ingreso.                         |
| T6      | Se apartaron ocho duplicados idénticos sin seguimiento. Ver [pruebas y pendientes](../../qa/mobile.md).                       |

## Decisiones de integración

- Las tareas compartían rutas y tipos generados. Se agruparon cambios relacionados en commits para mantener el conjunto compilable.
- Se actualizó Next.js y eslint-config-next a 16.4.6 tras el bloqueo de compilación de 16.4.3. Se aplicaron correcciones compatibles en el archivo de bloqueo. npm audit informó de cero vulnerabilidades conocidas tras la actualización.
- No se migraron cuentas reales. Antes de publicar, revisar el número de movimientos y reglas sin categoría que la migración conserva como gastos, y confirmar la moneda de los presupuestos antiguos. Coordinar aplicación y esquema y ensayar una recuperación desde respaldo.

## Notificaciones

- Para bases nuevas se desactiva el envío programado hasta configurar la URL propia. Las bases que ya aplicaron la migración de noviembre conservan su configuración. Revisar la URL antes de habilitar los envíos.
- Las migraciones 20261226000600 y 20261226000700 requieren la migración de notificaciones de noviembre. Si la base ya tiene migraciones de diciembre, comprobar el historial de migraciones antes de publicar. Coordinar el cambio de firma de push_budget_alert con la aplicación.
- Los registros previos de alertas no identifican la moneda. Puede repetirse una alerta ya emitida durante el mes de la actualización. Los avisos nuevos se deduplican por divisa.
- Se verificaron los umbrales 80 % y 100 %, el aislamiento entre COP y USD, los recordatorios, el rechazo sin secreto y la persistencia de preferencias. No se realizaron envíos externos.
