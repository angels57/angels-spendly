# Spendly móvil · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar prioridad al gasto mensual acumulado y facilitar el registro de un movimiento con una mano.

**Architecture:** Mantener las consultas en los componentes de servidor y extraer la presentación común del resumen. Separar la consulta rápida de Inicio y la configuración de Plan. Los formularios conservarán sus acciones, validaciones y mensajes de error actuales.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind, Supabase, Vitest y Playwright.

**Spec:** [Dirección visual y criterios](../specs/2026-12-26-spendly-movil.md) · [Render de referencia](../../design/spendly/index.html)

## Global Constraints

Partir de la versión local 5f27e13 o un descendiente que incluya quincena, bolsillos, créditos y alertas. Trabajar desde web. Leer AGENTS.md y las guías locales de Next antes de implementar. A representa `src/app/[lang]/(app)`, C representa `src/components`. Todos los textos pasan por `src/i18n/dictionaries/{es,en}.ts`.

Usar la matriz de tamaños y accesibilidad de la especificación. Conservar fechas locales, importes en centavos, precisión de cada divisa, navegación localizada, PWA, dictado y deshacer. Ejecutar Playwright contra Supabase local con cuentas sintéticas siguiendo docs/qa/mobile.md. Para cada tarea añadir el caso indicado a la suite, ejecutar primero y confirmar el fallo esperado. Después implementar, repetir en verde y crear un commit limitado a esa tarea. Nada de escrituras de prueba en producción.

## Review Focus

1. A 320 px la barra de entrada tapa Configurar quincena. T2 debe demostrar que se puede pulsar cada control.
2. Un ingreso o un aporte a bolsillo nunca aumenta el gasto. T3 separa clases y monedas.
3. Al consultar un mes pasado, el plan actual no debe parecer histórico. T3 y T4 separan períodos.
4. Una quincena que cruza febrero muestra el siguiente cobro real y sus topes. T5 verifica fechas y excesos.
5. Al cambiar el método de acceso se conserva el correo y el foco tiene un destino anunciado. T9 revisa teclado y lector.

## Fase 1 · Base visual y espacio útil

### T1 · Sistema visual y controles táctiles · P1

- [ ] Crear e2e/layout.spec.ts. En los editores de quincena y bolsillo comprobar `expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44)`. Ejecutar `npm run test:e2e -- layout.spec.ts`. Hoy existen controles de 32 px.
- [ ] En src/app/globals.css y C/ui/{button,input,card,drawer}.tsx definir escala 4/8/12/16/24/32 px, márgenes móviles 16–20 px, radios 12–20 px, violeta base #5943CF y tinta #201D35. Usar cifras tabulares, importe principal de 32–40 px adaptable y cuerpo de 16 px. Mantener variantes pequeñas solo si su zona táctil cumple el mínimo.
- [ ] Medir todas las variantes de botones, selectores de mes, micrófono y casillas con su etiqueta. Verificar contraste, foco y escalado al 200 % en ambos temas. Repetir layout. Commit `style: unify Spendly typography and touch targets`.

### T2 · Navegación, barra y teclado · P1

- [ ] En e2e/layout.spec.ts a 320 × 568 y 390 × 844 probar que el último control puede desplazarse hasta quedar libre. Verificar con `expect(await control.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})).toBe(true)`. Probar con y sin vista previa de dos líneas.
- [ ] En A/layout.tsx, C/{app-nav,dashboard-feed,keyboard-inset,quick-add}.tsx y src/app/globals.css separar el contenido desplazable del pie. Usar una sola zona inferior con altura en flujo, entrada sobre navegación y safe-area aplicada una vez. Reutilizar --keyboard-inset y --visual-viewport-height. Con teclado ocultar el menú sin desmontar el campo. Conservar el borrador y la posición al cerrar.
- [ ] Crear A/plan/page.tsx con la configuración existente de PayPanel y enlaces a presupuestos. Mantener los destinos localizados de Inicio, Movimientos y Categorías. Ajustes sigue en el encabezado. En escritorio conservar navegación superior y limitar el ancho de lectura. Mantener enlaces profundos desde avisos.
- [ ] Repetir layout con teclado simulado, rotación y reducción de movimiento. Comprobar que el enlace activo lleva aria-current y que el foco nunca queda detrás del pie. Commit `fix: reserve space for mobile navigation and entry`.

## Fase 2 · Inicio y captura

### T3 · Gasto mensual como cifra principal · P1

- [ ] Crear src/lib/home-summary.test.ts. Caso COP con gastos de 1.284.500, ingresos de 3.200.000 y gasto USD de 10. Esperar `expect(summary).toMatchObject({spentCents:128450000,incomeCents:320000000,balanceCents:191550000})`. Ejecutar `npm test -- src/lib/home-summary.test.ts` antes de crear el módulo.
- [ ] Crear `homeSummary(rows: SummaryRow[], currency: CurrencyCode)` en src/lib/home-summary.ts usando totalsByCurrency. Devolver esos tres campos y others. En C/month-summary.tsx poner mes y moneda junto al acumulado, debajo ingresos y balance, y mover el desglose completo a una vista desplegable. Mantener filtros, cierre de mes y navegación sin meses futuros.
- [ ] En A/page.tsx y C/{pay-panel,dashboard-feed,skeletons}.tsx mostrar una línea secundaria con remaining de available y period.to solo en el mes actual. Reutilizar la consulta del plan en src/lib/data.ts. Si no es válido, ofrecer corregirlo en Plan. Extraer las acciones de configuración del inicio. Limitar recientes al mes elegido y conservar Ver todos con el mismo filtro.
- [ ] En e2e/finance.spec.ts comprobar que un aporte virtual, un ingreso sin categoría y una moneda secundaria dejan intacto el acumulado COP. Probar también cero, números largos, gasto superior a ingresos, fallo de carga y diciembre a enero. Repetir ambas suites. Commit `feat: lead home with monthly spending`.

### T4 · Primer uso y entrada en lenguaje natural · P1

- [ ] En e2e/mobile.spec.ts comprobar que una cuenta vacía ofrece un solo primer paso y que `await expect(entry).toHaveValue("Almuerzo 25 mil")` tras tocar el ejemplo. Confirmar que no se escribe nada hasta pulsar Guardar.
- [ ] En C/{month-summary,dashboard-feed,quick-add,voice-button}.tsx crear el estado vacío breve con «Registra tu primer gasto». El ejemplo rellena el campo y lo enfoca. Presentar importe, fecha y categoría antes de guardar. Etiquetar la flecha para lectores de pantalla y confirmar el guardado. Al consultar un período anterior indicar explícitamente la fecha de registro.
- [ ] Probar «almuerzo 25 mil ayer», «Netflix 15 USD», registro sin conexión, reintento del modelo, permiso denegado y reconexión sin duplicar. Tras una corrección o error mantener el borrador. Ejecutar `npm run test:e2e -- mobile.spec.ts finance.spec.ts`. Commit `feat: guide first expense and preserve quick entry`.

## Fase 3 · Planificación

### T5 · Quincena en tres pasos · P1

- [ ] Extender e2e/pay-plan.spec.ts. Comprobar continuidad de valores al volver, cancelación sin escritura y fecha de febrero para días 15 y 31. Verificar en src/lib/pay-plan.test.ts que un plan de 500.000 COP con 150.000 gastados y sin topes adicionales deja 350.000 COP.
- [ ] En A/plan/page.tsx y C/{plan-editor,pay-panel}.tsx usar un editor dedicado con pasos «Cobros», «Compromisos» y «Gustos y disponible». Mostrar progreso, Atrás, Cancelar y Guardar al final. Enfocar título tras cada avance y primer error al validar. Reutilizar planSchema, payPeriod, margin y available.
- [ ] Explicar «Abono adicional a deudas» y «Dinero sin asignar». Mostrar el límite que reduce el disponible. Para un negativo usar «Excediste tu plan en…». Tratar categorías eliminadas y cambios de moneda sin perder el borrador. Nunca presentar un saldo bancario derivado.
- [ ] Ejecutar `npm test -- src/lib/pay-plan.test.ts` y `npm run test:e2e -- pay-plan.spec.ts`. Verificar que guardar una vez actualiza Inicio y Plan. Commit `feat: guide pay planning in three steps`.

### T6 · Bolsillos, metas, créditos y alertas · P2

- [ ] En e2e/pay-plan.spec.ts crear un bolsillo con meta y otro sin ella. Esperar que aportar y retirar conserve gasto, ingreso y balance. Probar también una cuota vinculada a crédito y la persistencia de preferencias.
- [ ] En C/{pockets,pay-panel,credit-panel,credit-tracker,push-settings}.tsx mostrar en Plan filas con emoji, saldo, meta opcional y progreso etiquetado. Abrir creación y edición en el drawer existente. Explicar al crear que el dinero sigue en el banco. Conservar aportes, retiros, abonos confirmados, alertas y sus enlaces. Separar capital confirmado de proyecciones.
- [ ] Verificar meta sobrepasada, ausencia de meta, créditos sin vincular y ausencia de permisos push. Ejecutar `npm test -- src/lib/pockets.test.ts` y la suite pay-plan. Commit `feat: simplify goals and credit management`.

## Fase 4 · Historial, categorías y acceso

### T7 · Movimientos · P2

- [ ] En e2e/finance.spec.ts distinguir mes vacío de búsqueda sin resultados. Verificar que Limpiar filtros devuelve la primera página y que ningún total depende de la página visible.
- [ ] En A/transactions/page.tsx y C/{manual-add,transaction-filters,transaction-list,transaction-groups}.tsx dar prioridad violeta a Añadir movimiento. Mantener Recurrentes como acción secundaria. Mostrar ingresos, gastos y balance del filtro actual, divisas separadas y estados vacíos con acción útil. Mantener gesto y alternativa visible de edición.
- [ ] Ejecutar la regresión de 1.002 movimientos, 21 páginas, filtros literales, eliminación con deshacer y CSV bilingüe. Commit `feat: clarify history totals and actions`.

### T8 · Categorías y presupuestos · P2

- [ ] Crear e2e/categories.spec.ts. Con gasto 320.000 y presupuesto 500.000 COP verificar `await expect(progress).toHaveAttribute("aria-valuenow","64")`. Comprobar que al cambiar de moneda desaparece el presupuesto COP y vuelve al regresar.
- [ ] En A/categories/page.tsx, C/{category-manager,budget-progress}.tsx y src/lib/data.ts reutilizar getSummary del mes y spentByCategory. Mostrar importe, límite y progreso cuando exista. Ocultar el contador cero y llevar palabras clave al editor. Conservar emojis, secciones de ingreso y gasto y acceso a editar. Marcar excesos también con texto.
- [ ] Ejecutar `npm run test:e2e -- categories.spec.ts`. Verificar ingresos sin presupuestos visibles, sin categoría, eliminación y restauración. Commit `feat: show monthly spending by category`.

### T9 · Acceso y recuperación · P1 accesibilidad, P2 textos

- [ ] Crear e2e/auth.spec.ts. Recorrer alta, recuperación y enlace con teclado. Al cambiar de modo esperar `await expect(page.getByRole("heading",{name:"Entrar con un enlace"})).toBeFocused()`. Al volver recuperar el foco de origen y el correo. Comprobar también que la contraseña no se arrastra.
- [ ] En src/app/[lang]/login/{page,login-form}.tsx dar título a cada modo, añadir Mostrar y Ocultar contraseña y mantener la ayuda de 8 a 72 caracteres en alta. Usar «Recuperar contraseña», «Enviar enlace de recuperación» y «Solicitar otro enlace» ante caducidad. Avisar antes de enviar que se debe abrir en el mismo navegador. Acortar el enlace secundario. Probar el lema «Anota tus gastos como hablas».
- [ ] Ejecutar `npm run test:e2e -- auth.spec.ts` en ambos idiomas usando correo local. Validar enlace caducado, estado pendiente, error anunciado y 320 px con zoom. Commit `fix: preserve focus and clarify sign-in recovery`.

## Fase 5 · Aceptación y publicación

### T10 · Revisión integral · P1

- [ ] Actualizar docs/qa/mobile.md con capturas reales de la matriz de la especificación. Comparar con los renders. Registrar diferencias justificadas, tiempos y fallos por navegador. Repetir la crítica de Impeccable con la misma cuenta sintética y el mismo alcance.
- [ ] Ejecutar `npm test && npm run typecheck && npm run lint -- --max-warnings=0 && npm run build`. Iniciar la compilación local y ejecutar `npm run test:e2e`. Exigir cero fallos, cero advertencias de lint y ausencia de desplazamiento horizontal. Verificar que los cambios solo afectan a la interfaz y las consultas previstas.
- [ ] Probar en Safari iOS y Chrome Android reales, con y sin instalación. Revisar teclado, área segura, voz, notificaciones, lectores de pantalla y reconexión. Registrar como pendiente cualquier prueba sin dispositivo. Verificar que usuarios nuevos identifican el gasto mensual, distinguen el disponible y pueden anotar un gasto sin ayuda.
- [ ] Revisar una vista previa antes de publicar. Documentar versión anterior y reversión de interfaz. Commit `test: document mobile acceptance and release checks`. El despliegue requiere una solicitud independiente.
