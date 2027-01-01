# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Uso personal: el propietario y, quizá, personas cercanas. Las decisiones se toman según su forma de llevar el dinero, no para captar usuarios ni para un público general.

La situación típica es la de alguien que cobra dos veces al mes en pesos colombianos y reparte su dinero entre Nequi, Daviplata y efectivo. Entra desde el móvil, muchas veces con prisa, para anotar un gasto o saber si puede permitirse una compra antes del próximo cobro.

## Product Purpose

Spendly muestra en qué se va el dinero del mes y cuánto queda para gastar hasta el próximo cobro, después de contar las cuotas, el ahorro y los gastos previstos. Anotar gastos rápido es el medio para que esas respuestas sean fiables.

Funciona bien cuando la persona abre la app, entiende enseguida cuánto lleva gastado y cuánto le queda, y sabe qué pago sigue.

## Positioning

Une en una sola respuesta el saldo actual, los pagos pendientes, el ahorro del plan y el límite para gustos: cuánto queda hasta cobrar. Un registro de gastos por sí solo no puede darla.

## Operating Context

- **A diario:** anotar compras en lenguaje natural («almuerzo 25 mil ayer»), por voz o a mano.
- **En cada cobro:** registrar el ingreso, reservar o pagar cuotas, apartar el ahorro y revisar el límite de gustos.
- **Cada domingo:** revisar los topes y comparar los movimientos con el banco.
- **Antes del siguiente cobro:** cerrar la quincena y comparar el gasto real con el plan.
- Es una PWA que se instala en el móvil. También se usa en tablet y escritorio.
- El banco y las billeteras quedan fuera de la app: los saldos se confirman a mano.

## Capabilities and Constraints

- Movimientos en lista o por categoría, categorías con límite mensual y grupo del plan, recurrentes, agenda de pagos, plan quincenal, tareas de la quincena, bolsillos, créditos, préstamos personales, informes, simulador de compras, avisos push y exportación a CSV.
- La app registra pagos, no los realiza. No mueve dinero ni se conecta a bancos.
- Los ingresos recurrentes se registran solos. Los gastos recurrentes quedan pendientes hasta confirmarlos en la agenda.
- Hay nueve monedas y ningún tipo de cambio, así que las monedas distintas se muestran por separado. COP va sin decimales.
- El modo sin conexión se activa en cada dispositivo. Guarda una copia de Inicio y envía los movimientos pendientes al recuperar la red.
- La voz se procesa en el dispositivo, tras descargar el modelo.
- La interfaz está en español e inglés. Todo texto nuevo va en ambos idiomas.
- Cada entrega lleva versión y novedades en los dos idiomas (ver `AGENTS.md`).

**Términos que no se deben mezclar**

- **Saldo actual:** dinero que hay hoy según el saldo confirmado y los movimientos.
- **Te queda hasta cobrar:** saldo menos lo apartado en bolsillos esta quincena, el ahorro pendiente, los pagos previstos y los gastos anotados con fecha futura antes del cobro. Aportar a un bolsillo no la cambia. En Inicio va en una fila, al pie de la tarjeta del mes.
- **Gastos del mes:** lo gastado en el mes del calendario hasta hoy. Es la cifra principal de Inicio.
- **Límite mensual:** tope opcional de una categoría para todo el mes del calendario. Se ve y se cambia en Movimientos → Por categoría.
- **Grupo del plan:** parte de la quincena en la que cuenta una categoría: necesidades, gustos, cuotas o abono extra. Se elige en Categorías; sin grupo, el gasto queda «Fuera del plan».
- **Disponible para gustos:** lo que queda del límite de gustos hasta el cobro. No es el saldo de la cuenta.
- **Margen del presupuesto:** diferencia frente al presupuesto de gastos. Es el único uso de «margen».
- **Sin asignar:** ingreso del plan que no se destinó a ningún gasto ni ahorro.
- **Proyección:** estimación hasta el cobro. No es un dato registrado.

**Sin decidir**

- Listas compartidas: la base de datos las contempla, pero la app usa una sola lista por persona.
- Tipos de cambio para sumar monedas.
- Registro de varios gastos en una frase y foto del recibo.

## Brand Commitments

- Nombre: «Angel’s Spendly», y «Spendly» en espacios cortos (`src/lib/brand.ts`).
- Se mantienen el violeta y la tipografía redondeada actuales.

## Evidence on Hand

- Capturas con datos de prueba en `docs/qa/spendly/` y referencias visuales en `docs/design/spendly/`.
- Revisiones de diseño anteriores en `.impeccable/critique/`.
- Especificaciones y planes en `docs/superpowers/`.
- No hay testimonios, métricas de uso, cifras de clientes ni precios. No se deben inventar.
- Faltan pruebas en iPhone y Android físicos.
- El repositorio es público: los ejemplos y las capturas usan cifras de prueba, nunca las reales del propietario.

## Product Principles

1. **Primero la respuesta.** Inicio muestra el gasto del mes y cuánto queda hasta cobrar; el cálculo se abre al tocarlo.
2. **Anotar no debe costar.** Si registrar un gasto da pereza, la respuesta deja de ser fiable.
3. **Cada cifra dice qué es.** Un saldo, un margen y una proyección no se confunden ni comparten nombre.
4. **La app acompaña la quincena.** El orden de las tareas y el plan siguen el ciclo de cobro. Inicio y Movimientos resumen el mes del calendario; Presupuesto, la quincena.
5. **Hecho para quien lo usa.** Ante la duda, gana la rutina real del propietario frente a la opción más general.

## Accessibility & Inclusion

No se ha fijado un requisito formal. Hoy `e2e/stability.spec.ts` comprueba con axe las reglas WCAG 2.1 A y AA, y la interfaz respeta la preferencia de movimiento reducido.
