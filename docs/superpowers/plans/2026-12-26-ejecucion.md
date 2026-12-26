# Ejecución de las mejoras financieras

Rama local `feature/integridad-financiera` basada en la copia local de main. El commit de notificaciones 9b2ffe4 de origin/main queda fuera de esta rama. Antes de integrar, revisar cómo filtra los presupuestos por moneda y cómo clasifica los ingresos.

| Tarea   | Resultado                                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| T1 y T2 | Tipo persistente y regeneración de tipos. Deshacer movimientos y reglas usa funciones transaccionales en la quinta migración. |
| T3      | Agregados SQL y detalle paginado. Búsqueda literal y retorno a la primera página si se vacía la actual.                       |
| T4      | Instantáneas con token de un solo uso. Prueba de 1.001 asociaciones y control de acceso.                                      |
| T5      | Un presupuesto por moneda. Se ocultan y conservan los presupuestos mientras la categoría sea ingreso.                         |
| T6      | Se apartaron ocho duplicados idénticos sin seguimiento. Ver [pruebas y pendientes](../../qa/mobile.md).                       |

## Decisiones de integración

- Las tareas compartían rutas y tipos generados. Se agruparon cambios relacionados en commits para mantener el conjunto compilable.
- Se actualizó Next.js y eslint-config-next a 16.4.6 tras el bloqueo de compilación de 16.4.3. Repetir la auditoría completa de dependencias por separado, especialmente Vite y cross-spawn.
- No se migraron cuentas reales. Antes de publicar, revisar el número de movimientos y reglas sin categoría que la migración conserva como gastos, y confirmar la moneda de los presupuestos antiguos. Coordinar aplicación y esquema y ensayar una recuperación desde respaldo.
