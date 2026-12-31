# Spendly · Alcance de simplificación P1–P3

Base revisada v0.8.0, commit f6c9872. Fuente de alcance: lista del propietario y requisito posterior de diseño responsive para móvil, tablet y desktop. Referencia visual de P1: comparativa de ocho vistas de la revisión de diseño del 29 de diciembre. Estos criterios permiten trabajar sin acceso al chat.

## Límites

Conservar el violeta, la tipografía, el registro rápido, los destinos y el idioma del usuario. Evitar sugerencias que copian la primera fila y preservar las que requieren intervención. No agregar funcionalidades. No ocultar advertencias sustantivas. Las cifras de esta especificación son ejemplos sintéticos en COP, nunca valores fijos de producción. Los plazos, anchos de pruebas y umbrales de verificación son decisiones técnicas propuestas.

## Recorridos de aceptación

- Inicio → simulador → Hasta el cobro. Saldo actual $1.557.017 menos pagos previos $760.000 y tendencia $9.800 da $787.217 antes de la compra. Menos compra $100.000 y ahorro pendiente $200.000 da $487.217 al cierre en ambas vistas. Al aplazar, el margen vuelve a $587.217. El límite diario orientativo puede ser menor por el presupuesto. Simular nunca escribe movimientos.
- Informe independiente. Gasto $310.000 de $1.276.500, uso 24,3 %, margen positivo $966.500. Etiquetar el exceso si cambia el signo. Conservar el dato de referencia al comparar con un plan parcial.
- Mi plan. Diferenciar el 75 % de aporte quincenal ($150.000 de $200.000) del 96 % de un bolsillo ($1.150.000 de $1.200.000). No sumar dos veces un aporte ni inventar capital. En tareas mostrar una sola reserva de $580.000 cuando agrupa Casa y Caja Social.
- Pruebas responsive en cada recorrido. Móvil de una columna con registro inferior alcanzable. Tablet con lateral legible y columnas solo si caben. Escritorio con ancho de lectura controlado. Ninguna tarea se acepta con desplazamiento horizontal, solapamientos o acciones inaccesibles. Revisar también estados sin datos, contenido largo, modo oscuro y teclado.

## Requisitos trazables

### 1. Unificar el significado de saldos, márgenes y proyecciones · P1

Mostrar el saldo actual con su fecha y usar la misma base al alternar Resumen y Hasta el cobro. El margen presupuestario sigue siendo otra medida.

### 2. Simplificar las respuestas del asistente · P1

Dar la conclusión y su consecuencia antes del desglose. Conservar comparaciones, historial semanal y alertas.

### 3. Corregir la jerarquía de los indicadores del informe · P1

Priorizar gasto real, presupuesto y diferencia con signo comprensible. Mantener navegación histórica y cierre.

### 4. Eliminar recomendaciones redundantes en las pantallas del plan · P1

Dar prioridad al contenido de presupuesto, créditos, ahorros y tareas. Mantener las sugerencias que sí resuelven algo.

### 5. Acercar advertencias financieras a sus indicadores · P2

Situar el aviso de comparación orientativa junto a la cifra que modifica.

### 6. Unificar navegación y botones de regreso · P2

Categorías pertenece a Movimientos. El informe pertenece a Mi plan y conserva su acceso directo desde Informes o Más. Regreso explícito para enlaces profundos.

### 7. Mejorar la recuperación de errores · P2

Mantener el error junto al borrador hasta corregirlo. Reintentar sin duplicar registros.

### 8. Simplificar estados vacíos · P2

En primer uso priorizar registrar un gasto. Un filtro sin resultados y un mes vacío no equivalen a primera instalación.

### 9. Mejorar la navegación de tablet · P2

Hacer legible la barra lateral y conservar un único sistema de navegación al rotar o redimensionar.

### 10. Reducir accesos duplicados en movimientos y categorías · P2

Añadir movimiento es la acción principal. Omitir importes cero solo cuando tampoco hay presupuesto para la categoría.

### 11. Compactar configuración y edición del plan · P2

Acercar Continuar al último campo en escritorio. Conservar los tres pasos y una única ruta de configuración cuando falta el plan.

### 12. Reorganizar ajustes · P2

Primero preferencias. Separar y colocar al final el cierre de sesión. Conservar el aviso sobre monedas.

### 13. Eliminar grupos vacíos y fechas repetidas · P3

Ocultar listas plegables sin elementos. Mantener las fechas cuando se necesita distinguir el pago previsto del realizado.

### 14. Simplificar acceso y recuperación de contraseña · P3

Una acción principal por modo. Requisito de ocho caracteres visible al escribir una nueva contraseña.

[Plan de implementación](../plans/2026-12-29-spendly-v0-9-simplificacion.md)
