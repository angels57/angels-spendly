# Spendly móvil · especificación de diseño

La última preferencia numerada fija el gasto acumulado como protagonista. La persona debe entender en tres segundos cuánto gastó este mes y, si tiene plan, qué margen le queda para gustos hasta cobrar. El registro rápido debe quedar al alcance del pulgar.

## Orden de lectura

1. Lista activa, moneda y Ajustes. Mover el correo a Cuenta.
2. Mes seleccionado y gasto acumulado en la moneda principal. Mostrar ingresos y balance del período en segundo plano. Separar las demás monedas.
3. Solo en el mes actual y con plan válido, disponible para gustos hasta la fecha del próximo cobro. Mostrar el motivo de los topes y cualquier exceso con texto y signo. Nunca llamarlo saldo de la cuenta.
4. Últimos movimientos del mes y enlace al historial filtrado. Plan reúne quincena, presupuestos, bolsillos, metas y créditos. Conservar acceso a categorías, recurrentes, cierre de mes, alertas y exportación.
5. Entrada rápida en Inicio. Navegación inferior con Inicio, Movimientos, Plan y Categorías. Con teclado abierto la entrada conserva prioridad y el menú inferior cede espacio.

## Identidad

Mantener la marca, tipografía redondeada, violeta y emojis de categoría. Usar cifras tabulares de alto contraste, alineación decimal, superficies claras y separadores tenues. Una sola superficie violeta protagonista. Evitar tarjetas dentro de tarjetas, degradados decorativos, sombras repetidas y gráficos sin escala. En oscuro mantener la jerarquía con fondos sobrios. Reservar verde para ingresos y rojo para excesos o errores, con signo y etiqueta.

## Estados y límites

- Sin movimientos, ofrecer un primer ejemplo editable de registro. Sin plan, ofrecer su configuración en Plan. Un fallo de carga lleva aviso y reintento, nunca cero ficticio.
- Los importes de los renders son ilustrativos en COP. No cambiar las fórmulas financieras, la base de datos, los permisos ni las preferencias de cada cuenta.
- Criterios propuestos para el diseño. Controles de al menos 44 × 44 px, entradas de 16 px, texto auxiliar de 14 px, contraste de texto normal ≥ 4,5:1 y foco visible. Mantener zoom, lector de pantalla y reducción de movimiento.
- Validar a 320 × 568, 390 × 844, 430 × 932 y 1440 × 900, en español e inglés, temas claro y oscuro. Revisar en iOS y Android reales con teclado, instalación y reconexión.
