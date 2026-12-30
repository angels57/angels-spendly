# Monai sin conexión · Diseño de las fases 1 y 2

## Experiencia

Una vez iniciada la sesión, la persona activa «Usar sin conexión en este dispositivo» en Ajustes. Explicar que los datos quedarán en este perfil del navegador y recomendarlo solo en dispositivos personales. Mostrar «Listo sin conexión» únicamente después de guardar la primera versión del inicio y verificar que el navegador puede abrir la interfaz local. El primer acceso y la renovación de sesión requieren internet.

Al registrar «mercado 85000», el disponible baja en cuanto se confirma la escritura local. Aparece «Guardado en este dispositivo» y un contador de pendientes. Al cerrar y reabrir en modo avión se ven el mismo saldo estimado, los movimientos pendientes, los 30 últimos movimientos confirmados, categorías, préstamos y obligaciones de la quincena guardada. Mostrar la hora de actualización y marcar datos desactualizados al cambiar de periodo. Si la fecha del próximo pago ya pasó, pedir una fecha concreta para un préstamo nuevo.

La pantalla de pendientes distingue esperando conexión, requiere iniciar sesión y requiere revisión. Permite reintentar o retirar con confirmación un movimiento rechazado de forma definitiva. Una respuesta perdida requiere comprobar el UUID antes de permitir retirar. Al recibir conectividad, abrir la app o volver al primer plano, sincronizar automáticamente. Ofrecer también «Sincronizar ahora». El funcionamiento con la app cerrada depende del navegador y queda fuera de la garantía.

## Restricciones comunes

- Next.js 16, React, TypeScript, Supabase, Dexie, dexie-react-hooks y el service worker existente. Sin servicio externo nuevo.
- Importes enteros en centavos. Cada operación conserva UUID, usuario, lista, moneda y fecha local de captura.
- Solo texto de interfaz en los diccionarios ES y EN. Mantener el flujo actual en equipos sin modo local.
- Caché pública solo para interfaz estática. Separar datos por usuario y lista en IndexedDB. Nunca guardar secretos, tokens ni páginas privadas en Cache Storage.
- Un préstamo cambia el efectivo y la deuda, sin sumarse a ingresos ni gastos. Una cuenta por cobrar futura nunca aumenta el disponible de hoy.
- Una única vía de envío por operación. El servidor verifica sesión, permisos, contenido y duplicados.
- Probar únicamente con Supabase local. Publicación y migraciones de producción quedan fuera del plan.

## Alcance y límites

La primera entrega cubre gastos e ingresos manuales o por entrada rápida, préstamos en ambas direcciones, pagos y cobros parciales o totales. El dictado se ofrece sin red solo si el navegador ya lo admite. La segunda añade arranque en frío y lectura del inicio. Activar ambas juntas para usuarios finales. Editar movimientos confirmados, cambiar vencimientos, editar presupuestos, créditos o bolsillos y resolver conflictos complejos entre dispositivos requieren conexión en esta versión.

El dispositivo conserva datos financieros legibles en el perfil local. Separar cuentas evita mezclas accidentales, sin proteger frente a quien controle un perfil desbloqueado. El cierre explícito borra el acceso local y los datos de la sesión. Con pendientes ofrecer sincronizar primero, cancelar o descartar explícitamente antes de salir. La caducidad involuntaria conserva la cola bloqueada para el mismo usuario. Si el navegador borra el almacenamiento, los pendientes sin enviar se pierden. Solicitar almacenamiento persistente y explicar este límite.

## Criterio de aceptación

Con 1.000 disponibles, registrar un gasto de 100, un préstamo recibido de 500 y un abono de 200. Esperar 1.200 disponibles, 300 por devolver y un único gasto de 100 tras cada reapertura y tras sincronizar. Si el pago vencía en esta quincena, mantener 200 pagados y 300 reservados. Un segundo dispositivo que ya liquidó la deuda debe provocar revisión del abono y recálculo. Ninguna prueba debe depender de notificaciones reales.

