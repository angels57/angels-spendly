# Spendly v0.9.0 · P1, P2 y P3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simplificar la v0.8.0 en 14 entregas comprobables, manteniendo los flujos financieros y la experiencia responsive de celular, tablet y escritorio.

**Architecture:** Mantener App Router, los componentes actuales y las lecturas existentes de Supabase. Derivar la presentación de las mismas cifras en centavos, conservar la lógica en src/lib y mantener el texto traducible en src/i18n. Cada tarea incluye sus pruebas y su revisión responsive.

**Tech Stack:** Next.js 16.4.6, React 19.3.0, TypeScript, Tailwind CSS, Base UI, Supabase, Vitest y Playwright.

**Spec:** [Alcance, ejemplos y criterios de aceptación](../specs/2026-12-29-spendly-v0-9-simplificacion.md)

## Global Constraints

- Un único plan. P1 es imprescindible para v0.9.0. P2 y P3 son lotes posteriores en el mismo documento, sin asignarles versiones ni autorizar despliegues.
- Cero funcionalidades nuevas. Una acción principal por pantalla, una recomendación útil como máximo y detalles secundarios bajo demanda.
- Conservar diseño, números, validaciones, permisos, rutas, borradores, accesibilidad, ES/EN y temas claro/oscuro. Sin migraciones, nuevos paquetes, captura de datos reales ni cambios en las fórmulas financieras.
- Garantizar diseño responsive en celular, tablet y desktop en cada tarea mediante la matriz R. Una captura aislada o una prueba en un solo tamaño no bastan.
- Trabajar desde la raíz Git web. Leer AGENTS.md y la guía pertinente de node_modules/next/dist/docs/ antes de modificar código. Partir de f6c9872 o de un sucesor verificado.
- Usar el registro de versiones y package.json/package-lock.json solo al preparar la entrega aprobada. Este plan no publica ni cambia la versión.

## Review Focus

- R1 · Al pasar por cero o cambiar la compra, ambas vistas deben conservar signo, centavos y una sola deducción del ahorro. Tarea 1.
- R2 · Un presupuesto de cero o de referencia nunca debe parecer una comparación exacta ni producir un porcentaje infinito. Tareas 3 y 5.
- R3 · Un pago con capital por verificar debe mantener su acción aunque se oculten sugerencias repetidas. Tarea 4.
- R4 · Al fallar la red y reintentar, el texto y la categoría deben sobrevivir y debe quedar una sola operación. Tarea 7.
- R5 · Al rotar, cruzar un corte de navegación o ampliar el texto, el foco y la acción final deben seguir accesibles sin superponerse. Tareas 6, 9, 11 y 14.

---

## Mapa de archivos y responsabilidades

Las rutas de cada tarea son relativas a web. Los módulos compartidos se amplían en la tarea propietaria y se reutilizan después.

| Área                     | Responsabilidad y ubicación                                                                                                                | Tareas      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| Cálculo y presentación   | src/lib/outlook.ts, src/components/cash-view.tsx, outlook-dialog.tsx y runway.tsx. Una única proyección para las dos vistas.               | 1–2         |
| Informe y plan           | src/app/[lang]/(app)/plan, src/components/tracking.tsx, plan-overview.tsx, credit-tracker.tsx, pockets.tsx y plan-editor.tsx.              | 3–5, 11, 13 |
| Navegación y captura     | src/components/app-nav.tsx, quick-add.tsx, dashboard-feed.tsx y src/app/globals.css.                                                       | 6–11        |
| Ajustes, agenda y acceso | Páginas de ajustes, acceso y recuperación, src/components/agenda.tsx y diccionarios.                                                       | 12–14       |
| Pruebas                  | Crear e2e/responsive-check.ts en T1. Extender los escenarios locales existentes en e2e y Vitest. No crear otra aplicación de demostración. | Todas       |

## Preparación común y matriz R

Seguir docs/qa/mobile.md. Para las iteraciones usar npm run dev -- -H 127.0.0.1 -p 3377 con NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY de Supabase local. En otra terminal preparar API_URL, SERVICE_ROLE_KEY locales y PLAYWRIGHT_BASE_URL=http://127.0.0.1:3377. La clave de servicio se entrega únicamente al proceso de pruebas. Conservar las protecciones contra dominios remotos. No reiniciar ni vaciar la base del usuario. Un error de entorno no cuenta como prueba roja.

| Perfil  | Ventanas CSS obligatorias              | Qué comparar                                                                                                   |
| ------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Celular | 320×568, 390×844, 430×932, 844×390     | Registro fijo, teclado, última fila, foco y acción primaria alcanzables. Al girar, conservar borrador.         |
| Tablet  | 768×1024, 820×1180, 834×1194, 1024×768 | Lateral legible, paneles y diálogos dentro del área visible.                                                   |
| Desktop | 1280×800, 1440×900, 1920×1080          | Columnas alineadas, lectura cómoda y acciones próximas al dato. Probar lateral abierto y plegado donde exista. |

Como parte de la prueba roja de T1 crear `export async function checkResponsive(page: Page, key: string, scope: Locator): Promise<void>` en e2e/responsive-check.ts. Importar Page, Locator, test y expect de @playwright/test. En cada tarea invocarla dentro del escenario con sesión y estado preparados, antes de limpiar datos. Pasar como scope el diálogo abierto o el contenido principal visible. Restaurar tamaño y scroll al salir. Usar un identificador de escenario único por tarea y estado. No anidar la matriz dentro de otro bucle de tamaños. En cash.spec.ts y pay-plan.spec.ts dispararla solo en la iteración de 390 px. En cada paso 1 añadir la llamada antes de corregir la interfaz y usar el selector apropiado para el estado. Ejemplo para un diálogo abierto de T2:

```ts
await checkResponsive(page, "T02-compra", page.getByRole("dialog"));
```

- R5 en cada flujo editable. Rellenar sin confirmar, cambiar entre vertical y horizontal y verificar que se conserva el valor. En el perfil activo comprobar que el botón principal puede recibir un clic sin ejecutarlo.

```ts
const input = page.locator("input[name=income]");
const original = await input.inputValue();
await page.setViewportSize({ width: 844, height: 390 });
await expect(input).toHaveValue(original);
await page.getByRole("button", { name: "Continuar" }).click({ trial: true });
await page.setViewportSize({ width: 390, height: 844 });
```

Estas aserciones son comunes a los 14 pasos rojos y verdes.

```ts
await expect(scope).toBeVisible();
const overflow = await page.evaluate(() => {
  const nodes = document.querySelectorAll('html, #app-scroll, [role="dialog"]');
  return Math.max(
    0,
    ...Array.from(nodes, (n) => n.scrollWidth - n.clientWidth),
  );
});
expect(overflow, key).toBeLessThanOrEqual(1);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({
  path: test.info().outputPath(key + "-" + width + "x" + height + ".png"),
  animations: "disabled",
});
```

- R completa por tarea. Iterar las once medidas anteriores con page.setViewportSize. Elegir selectores que sigan encontrando el elemento tras cambiar el diseño. En T6, T9 y T11 añadir 370/371, 700/701, 767/768, 999/1000, 1100/1101 y 1149/1150 px de ancho con 900 px de alto. Verificar un solo destino activo, sin perder el texto escrito.
- Evidencia visual por tarea. Revisar 390×844, 834×1194 y 1440×900 en ES y EN, claro y oscuro. Comprobar contraste, importes largos, foco visible, orden del teclado y último control con texto al 125 %. Usar clic de prueba de Playwright sobre el control primario para detectar obstrucciones. Revisar capturas manualmente y corregir el origen de cualquier recorte. Prohibido silenciar un fallo mediante overflow-x:hidden global.
- Con teclado virtual real y rotación, verificar registro, simulador y contraseña en un teléfono y una tablet antes de aceptar la entrega. La emulación no garantiza el comportamiento de todos los navegadores. Registrar dispositivo, navegador, resultado y capturas en el informe de QA. Si falta evidencia, marcar pendiente.
- Cada prueba de navegador amplía el archivo indicado dentro del test existente, con test.step y el título de tarea. No depender de la fecha real ni de un saldo de producción. Reusar local, page y los selectores de cada fixture. Los ejemplos de código representan aserciones en sus puntos del flujo, no una sustitución del escenario. Para datos de calendario usar fechas relativas al reloj de prueba.
- Los comandos de commit incluyen solo rutas de la tarea. Revisar git diff --cached antes de confirmar. Si un archivo contiene cambios ajenos, seleccionar únicamente los fragmentos del alcance. En todas las tareas aplicar el mismo contrato de revisión. Resolver todo incumplimiento de R antes del commit.

## P1 · Imprescindible para v0.9.0

### Task 1: Unificar el significado de saldos, márgenes y proyecciones

**Files:**

- Modify: `src/lib/outlook.ts`
- Test: `src/lib/outlook.test.ts`
- Modify: `src/components/cash-view.tsx`
- Modify: `src/components/outlook-dialog.tsx`
- Modify: `src/components/runway.tsx`
- Modify: `src/i18n/outlook.ts`
- Modify: `src/i18n/runway.ts`
- Create: `e2e/responsive-check.ts`
- Test: `e2e/cash.spec.ts`

**Interfaces:**

- Consumes: Outlook["projection"], simulate(question: string, currency: string, locale: Locale) y runway().last.protectedBalance
- Produces: export function closingMargin(close: number, savings: number, purchase: number): number en src/lib/outlook.ts. Aplicar en ambas vistas al mismo p.close.

- [ ] **Step 1: Escribir la prueba roja · T01**. Añadir a src/lib/outlook.test.ts con Vitest e importar closingMargin. En cash.spec.ts localizar el importe con dialog.locator("section strong").first() y guardar el importe del encabezado después de simular y compararlo tras pulsar Hasta el cobro.

```ts
it("R1 · margen con una sola reserva", () => {
  expect(closingMargin(78721700, 20000000, 10000000)).toBe(48721700);
  expect(closingMargin(301, 200, 101)).toBe(0);
  expect(closingMargin(301, 200, 102)).toBe(-1);
});

// En cash.spec.ts con una compra válida, antes del cambio de vista
const projected = await dialog.locator("section strong").first().innerText();
// Después del clic ya existente en Hasta el cobro
await expect(dialog.locator("section strong").first()).toHaveText(projected);
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm test -- src/lib/outlook.test.ts && npm run test:e2e -- e2e/cash.spec.ts --workers=1`. FAIL esperado. Falta closingMargin o difieren los encabezados al cambiar de vista.
- [ ] **Step 3: Implementar el cambio mínimo**. Restar ahorro y compra una vez de la proyección ya neta de pagos y tendencia. Conservar saldo real al día de hoy en Inicio. Mantener «Saldo actual» como etiqueta independiente de la fecha para preservar el acceso por texto exacto. Etiquetar el resultado «Margen al cierre» con fecha y estado de la compra. Sin plan, mantener la invitación a configurarlo.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm test -- src/lib/outlook.test.ts && npm run test:e2e -- e2e/cash.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R01**. Aplicar la matriz R al flujo «Unificar el significado de saldos, márgenes y proyecciones». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- src/lib/outlook.ts src/lib/outlook.test.ts src/components/cash-view.tsx src/components/outlook-dialog.tsx src/components/runway.tsx src/i18n/outlook.ts src/i18n/runway.ts e2e/responsive-check.ts e2e/cash.spec.ts
git commit -m "refactor: unifica el margen simulado"
```

### Task 2: Simplificar las respuestas del asistente

**Files:**

- Modify: `src/components/outlook-dialog.tsx`
- Modify: `src/components/runway.tsx`
- Modify: `src/components/cash-view.tsx`
- Modify: `src/i18n/outlook.ts`
- Modify: `src/app/globals.css`
- Test: `e2e/cash.spec.ts`

**Interfaces:**

- Consumes: closingMargin de T1, dailyPlan y question compartida
- Produces: OutlookDialog y Runway mantienen sus props. El resultado usa role="status" y el desglose usa details/summary.

- [ ] **Step 1: Escribir la prueba roja · T02**. En cash.spec.ts después de introducir la compra de $100.000, usar el dialog existente. Actualizar las comprobaciones de cifras que pasan al desglose para abrirlo primero.

```ts
await expect(dialog.getByRole("status").first()).toContainText(/cabe/);
await expect(dialog.getByText("Saldo inmediato")).toBeHidden();
await dialog.getByText("Cómo se calcula").click();
await expect(dialog.getByText("Saldo inmediato")).toBeVisible();
await dialog.getByText("Cómo se calcula").click();
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/cash.spec.ts --workers=1`. FAIL esperado. Saldo inmediato está visible antes de expandir.
- [ ] **Step 3: Implementar el cambio mínimo**. Mostrar respuesta, margen y límite diario. Plegar importes intermedios y escenarios. Durante la simulación retirar del primer plano el resumen semanal y las oportunidades. Al borrar, restaurarlos. Conservar el aviso de faltante y el acceso desde Inicio aunque no haya sugerencia.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/cash.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R02**. Aplicar la matriz R al flujo «Simplificar las respuestas del asistente». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- src/components/outlook-dialog.tsx src/components/runway.tsx src/components/cash-view.tsx src/i18n/outlook.ts src/app/globals.css e2e/cash.spec.ts
git commit -m "refactor: prioriza la respuesta del simulador"
```

### Task 3: Corregir la jerarquía de los indicadores del informe

**Files:**

- Modify: `src/app/[lang]/(app)/plan/report/page.tsx`
- Modify: `src/i18n/tracking.ts`
- Modify: `src/components/tracking.tsx`
- Test: `e2e/pay-plan.spec.ts`

**Interfaces:**

- Consumes: summarize(plan, activity) → spent, budget, actual. gap = budget − spent
- Produces: Overview conserva label, value, note, metric, amount, expense. Report usa spent como value y el valor absoluto de gap como amount.

- [ ] **Step 1: Escribir la prueba roja · T03**. En pay-plan.spec.ts dentro de la visita al informe con gasto 110.000. Reutilizar los registros de la prueba. Para R2, repetir al final de la prueba con los cuatro rubros de gasto en cero y gastos existentes. Si el esquema rechaza ese presupuesto, cubrir el caso directamente con una prueba unitaria de la presentación del porcentaje y conservar la validación del plan.

```ts
const banner = page.locator(".period-review .tracking-banner");
await expect(banner.locator("strong")).toContainText("110.000");
await expect(banner).toContainText("Margen del presupuesto");
// Tras cambiar a un plan de prueba con presupuesto cero
await expect(banner).not.toContainText(/NaN|Infinity|% de /);
await expect(banner).toContainText("Exceso");
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/pay-plan.spec.ts --workers=1`. FAIL esperado. El importe principal actual es la diferencia.
- [ ] **Step 3: Implementar el cambio mínimo**. Rotular «Gastos de la quincena». Mostrar porcentaje de uso solo con presupuesto positivo. Indicar «Exceso» si gap es negativo. Conservar meta de ahorro y cierre, evitando repetir el gasto en el lateral.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/pay-plan.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R03**. Aplicar la matriz R al flujo «Corregir la jerarquía de los indicadores del informe». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- 'src/app/[lang]/(app)/plan/report/page.tsx' src/i18n/tracking.ts src/components/tracking.tsx e2e/pay-plan.spec.ts
git commit -m "refactor: destaca el gasto real en informes"
```

### Task 4: Eliminar recomendaciones redundantes en las pantallas del plan

**Files:**

- Modify: `src/components/plan-overview.tsx`
- Modify: `src/components/credit-tracker.tsx`
- Modify: `src/components/pockets.tsx`
- Modify: `src/app/[lang]/(app)/plan/tasks/task-list.tsx`
- Modify: `src/app/globals.css`
- Test: `e2e/agenda.spec.ts`
- Test: `e2e/pay-plan.spec.ts`

**Interfaces:**

- Consumes: risk, review, status.pending, batch y current de los componentes existentes
- Produces: Mantener las props públicas y los manejadores de vinculación, aporte y revisión de cuota. En ausencia de una acción distinta, omitir el artículo .spend-advice.

- [ ] **Step 1: Escribir la prueba roja · T04**. En pay-plan.spec.ts reemplazar la expectativa universal de tarjeta en el bucle por estado. Para R3 comprobar antes y después de confirmar el capital del préstamo de prueba.

```ts
const reviewCard = page.locator(".plan-credits .spend-advice");
await expect(reviewCard.getByRole("button")).toBeVisible();
// Tras la confirmación y la recarga existentes
await expect(reviewCard).toHaveCount(0);
await expect(page.locator(".loan-detail summary")).toContainText("Préstamo");
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/agenda.spec.ts e2e/pay-plan.spec.ts --workers=1`. FAIL esperado. Persiste una sugerencia de cuota ya visible tras confirmar.
- [ ] **Step 3: Implementar el cambio mínimo**. Presupuesto solo con riesgo real. Crédito con capital pendiente conserva confirmación. Ahorros separa aporte pendiente y progreso del bolsillo, usando Aportar en su fila. Tareas integra el compromiso en la primera fila solo si la acción coincide. Mantener Ver agenda y alertas independientes. En agenda.spec.ts comprobar una sola reserva del lote. Reemplazar el clic en «Revisar aporte» por «Aportar» del bolsillo de prueba. Replegar columnas vacías.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/agenda.spec.ts e2e/pay-plan.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R04**. Aplicar la matriz R al flujo «Eliminar recomendaciones redundantes en las pantallas del plan». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- src/components/plan-overview.tsx src/components/credit-tracker.tsx src/components/pockets.tsx 'src/app/[lang]/(app)/plan/tasks/task-list.tsx' src/app/globals.css e2e/agenda.spec.ts e2e/pay-plan.spec.ts
git commit -m "refactor: elimina recomendaciones repetidas"
```

## P2 · Siguiente fase

### Task 5: Acercar advertencias financieras a sus indicadores

**Files:**

- Modify: `src/app/[lang]/(app)/plan/report/page.tsx`
- Modify: `src/i18n/tracking.ts`
- Modify: `src/components/tracking.tsx`
- Modify: `src/components/credit-tracker.tsx`
- Test: `e2e/pay-plan.spec.ts`

**Interfaces:**

- Consumes: period.reference, r.reference y review
- Produces: El indicador condicionado referencia la nota visible mediante aria-describedby. IDs report-reference y credit-review independientes.

- [ ] **Step 1: Escribir la prueba roja · T05**. Con el informe orientativo de la prueba y un crédito sin confirmar, comprobar cada relación en la visita correspondiente.

```ts
await expect(
  page.locator(".period-review .tracking-banner strong"),
).toHaveAttribute("aria-describedby", "report-reference");
await expect(page.locator("#report-reference")).toBeVisible();
// En Créditos antes de confirmar
await expect(page.locator("#credit-review")).toBeVisible();
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/pay-plan.spec.ts --workers=1`. FAIL esperado. El importe carece de relación accesible con el aviso.
- [ ] **Step 3: Implementar el cambio mínimo**. Pasar descriptionId?: string a Overview en src/components/tracking.tsx. Asociar el strong con su aviso. Suprimir atributo y nota si la condición desaparece. Conservar la explicación completa mediante la ayuda existente.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/pay-plan.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R05**. Aplicar la matriz R al flujo «Acercar advertencias financieras a sus indicadores». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- 'src/app/[lang]/(app)/plan/report/page.tsx' src/i18n/tracking.ts src/components/tracking.tsx src/components/credit-tracker.tsx e2e/pay-plan.spec.ts
git commit -m "refactor: asocia avisos con cifras"
```

### Task 6: Unificar navegación y botones de regreso

**Files:**

- Modify: `src/components/app-nav.tsx`
- Modify: `src/components/category-manager.tsx`
- Modify: `src/app/[lang]/(app)/plan/report/page.tsx`
- Modify: `src/app/[lang]/(app)/transactions/page.tsx`
- Modify: `src/app/globals.css`
- Test: `e2e/guide.spec.ts`
- Modify: `src/i18n/responsive.ts`
- Test: `e2e/workspace.spec.ts`

**Interfaces:**

- Consumes: splitLocale(usePathname()).path, useWide() y localHref
- Produces: AppNav() conserva sus destinos. Categorías activa Movimientos en ambos modos. Informe activa Informes en ancho amplio y Más en móvil, con enlace «Volver a Mi plan».

- [ ] **Step 1: Escribir la prueba roja · T06**. En workspace.spec.ts, dentro de la sesión local y antes de comprobar Ajustes, recorrer ambos destinos en 390, 834 y 1440 px.

```ts
await page.goto("/es/categories");
await expect(
  page.locator('.spendly-nav a[href$="/transactions"]:visible'),
).toHaveAttribute("aria-current", "page");
await page.goto("/es/plan/report");
await expect(
  page.getByRole("link", { name: "Volver a Mi plan" }),
).toHaveAttribute("href", "/es/plan");
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/guide.spec.ts e2e/workspace.spec.ts --workers=1`. FAIL esperado. En móvil la selección actual recae en Más para Categorías.
- [ ] **Step 3: Implementar el cambio mínimo**. Retirar Categorías del estado activo de Más, dar acceso directo desde el título móvil de Movimientos y usar un enlace de retorno a Movimientos en Categorías. Mantener el acceso de Más usado por cash.spec.ts sin marcar dos destinos activos. Traducir el regreso en src/i18n/responsive.ts. Incluir retorno del informe sin plan.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/guide.spec.ts e2e/workspace.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R06**. Aplicar la matriz R al flujo «Unificar navegación y botones de regreso». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- src/components/app-nav.tsx src/components/category-manager.tsx 'src/app/[lang]/(app)/plan/report/page.tsx' 'src/app/[lang]/(app)/transactions/page.tsx' src/app/globals.css e2e/guide.spec.ts src/i18n/responsive.ts e2e/workspace.spec.ts
git commit -m "refactor: alinea destinos y regreso"
```

### Task 7: Mejorar la recuperación de errores

**Files:**

- Modify: `src/components/quick-add.tsx`
- Modify: `src/components/quick-dock.tsx`
- Test: `e2e/mobile.spec.ts`

**Interfaces:**

- Consumes: typed, requestId, createTransaction, t.quickAdd.missingAmount y t.errors
- Produces: QuickAdd conserva las props públicas y usa un error local string | null asociado al campo mediante aria-describedby.

- [ ] **Step 1: Escribir la prueba roja · T07**. En mobile.spec.ts, tras probar el ejemplo, usar entry y t de ambos idiomas. Para R4, en un caso independiente interceptar el primer POST con cabecera next-action, ejecutar route.fetch() y abortar su respuesta. Reintentar el mismo borrador. Usar local y data.user.id existentes.

```ts
await entry.fill("Atlas");
await entry.press("Enter");
await expect(page.locator(".quick-dock:visible [role=alert]")).toContainText(
  t.quickAdd.missingAmount,
);
// Tras simular la pérdida de respuesta y reenviar «Atlas 2500»
const saved = await local
  .from("transactions")
  .select("id")
  .eq("created_by", data.user.id)
  .eq("amount", 2500)
  .throwOnError();
expect(saved.data).toHaveLength(1);
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/mobile.spec.ts --workers=1`. FAIL esperado. No existe error persistente dentro del formulario.
- [ ] **Step 3: Implementar el cambio mínimo**. Sustituir el aviso efímero de error por texto accesible junto al campo. Conservar categoría, origen por voz y clave de reintento para el mismo envío. Borrar el error al corregir o completar. No tocar el mensaje de éxito.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/mobile.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R07**. Aplicar la matriz R al flujo «Mejorar la recuperación de errores». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- src/components/quick-add.tsx src/components/quick-dock.tsx e2e/mobile.spec.ts
git commit -m "refactor: conserva errores y borradores"
```

### Task 8: Simplificar estados vacíos

**Files:**

- Modify: `src/app/[lang]/(app)/page.tsx`
- Modify: `src/components/cash-dashboard.tsx`
- Modify: `src/components/cash-view.tsx`
- Modify: `src/components/dashboard-feed.tsx`
- Test: `e2e/cash.spec.ts`
- Test: `e2e/mobile.spec.ts`

**Interfaces:**

- Consumes: firstUse calculado en la página de Inicio y advice.kind
- Produces: CashDashboard y CashView reciben firstUse: boolean. Mantener dashboardData(list, now) sin cambios.

- [ ] **Step 1: Escribir la prueba roja · T08**. En el primer acceso de mobile.spec.ts antes de probar el ejemplo. En cash.spec.ts conservar la alerta por compromisos y la comprobación de saldo.

```ts
await expect(
  page.getByRole("heading", { name: t.homeDesign.first }),
).toBeVisible();
await expect(page.locator(".home-summary .spend-advice")).toHaveCount(0);
await expect(entry).toBeVisible();
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/cash.spec.ts e2e/mobile.spec.ts --workers=1`. FAIL esperado. Aparecen dos llamadas a empezar.
- [ ] **Step 3: Implementar el cambio mínimo**. Pasar firstUse a la tarjeta. Ocultar la sugerencia genérica de configurar y el simulador en primer uso sin compromisos. Conservar alertas reales. Mantener el ejemplo que rellena sin guardar, el acceso a Mi plan y espacio inferior suficiente para el campo fijo.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/cash.spec.ts e2e/mobile.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R08**. Aplicar la matriz R al flujo «Simplificar estados vacíos». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- 'src/app/[lang]/(app)/page.tsx' src/components/cash-dashboard.tsx src/components/cash-view.tsx src/components/dashboard-feed.tsx e2e/cash.spec.ts e2e/mobile.spec.ts
git commit -m "refactor: prioriza el primer movimiento"
```

### Task 9: Mejorar la navegación de tablet

**Files:**

- Modify: `src/app/globals.css`
- Modify: `src/components/app-nav.tsx`
- Test: `e2e/layout.spec.ts`
- Test: `e2e/workspace.spec.ts`

**Interfaces:**

- Consumes: useWide(), .spendly-nav, .more-trigger y .wide-link
- Produces: Usar 701 px como comienzo de la barra lateral. Etiquetas visibles en 701–999 px con mínimo propuesto de 0.8125rem a tamaño base.

- [ ] **Step 1: Escribir la prueba roja · T09**. Extender workspace.spec.ts con 700, 701, 768, 820, 834, 999, 1000 y 1024. R5 incluye repetir la secuencia inversa con texto al 125 %.

```ts
const nav = page.locator(".spendly-nav:visible");
await expect(nav).toHaveCount(1);
await expect(nav.locator(".more-trigger:visible")).toHaveCount(
  width <= 700 ? 1 : 0,
);
if (width >= 701 && width < 1000) {
  const label = nav.locator(".wide-link span:visible").first();
  expect(
    await label.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
  ).toBeGreaterThanOrEqual(13);
  expect(await label.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
    true,
  );
}
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/layout.spec.ts e2e/workspace.spec.ts --workers=1`. FAIL esperado. Las etiquetas actuales de tablet quedan por debajo del mínimo propuesto.
- [ ] **Step 3: Implementar el cambio mínimo**. Ajustar ancho del lateral y espaciado sin ocultar nombres. Mantener colapso manual desde 1000 px y conservar el destino activo al girar. No aplicar a 701 px la expectativa de panel lateral de edición de 1000 px.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/layout.spec.ts e2e/workspace.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R09**. Aplicar la matriz R al flujo «Mejorar la navegación de tablet». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- src/app/globals.css src/components/app-nav.tsx e2e/layout.spec.ts e2e/workspace.spec.ts
git commit -m "refactor: mejora lectura del lateral en tablet"
```

### Task 10: Reducir accesos duplicados en movimientos y categorías

**Files:**

- Modify: `src/app/[lang]/(app)/transactions/page.tsx`
- Modify: `src/components/category-manager.tsx`
- Modify: `src/app/globals.css`
- Test: `e2e/categories.spec.ts`
- Test: `e2e/workspace.spec.ts`

**Interfaces:**

- Consumes: active path de T6, amounts, budget y enlaces existentes
- Produces: TransactionsView mantiene filtros y ManualAdd. CategoryManager conserva edición y acceso a Sin categoría.

- [ ] **Step 1: Escribir la prueba roja · T10**. En Movimientos con barra lateral visible y en Categorías con importes a cero, dentro de workspace y categories respectivamente.

```ts
await expect(page.locator('a[href$="/recurring"]:visible')).toHaveCount(1);
await expect(
  page.getByRole("button", { name: "Añadir movimiento" }),
).toBeVisible();
// En categorías sin gasto y sin límite
await expect(
  page.locator(".category-page li").getByText(/^\$\s*0$/),
).toHaveCount(0);
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/categories.spec.ts e2e/workspace.spec.ts --workers=1`. FAIL esperado. Existen dos enlaces visibles a la misma agenda.
- [ ] **Step 3: Implementar el cambio mínimo**. Ocultar el segundo acceso a Recurrentes desde 701 px. Mantenerlo en móvil cuando la navegación lo agrupa en Más. Mostrar ceros de presupuestos definidos y conservar los nombres y botones de edición.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/categories.spec.ts e2e/workspace.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R10**. Aplicar la matriz R al flujo «Reducir accesos duplicados en movimientos y categorías». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- 'src/app/[lang]/(app)/transactions/page.tsx' src/components/category-manager.tsx src/app/globals.css e2e/categories.spec.ts e2e/workspace.spec.ts
git commit -m "refactor: reduce accesos e importes redundantes"
```

### Task 11: Compactar configuración y edición del plan

**Files:**

- Modify: `src/components/plan-editor.tsx`
- Modify: `src/components/pay-panel.tsx`
- Modify: `src/app/globals.css`
- Test: `e2e/pay-plan.spec.ts`

**Interfaces:**

- Consumes: plan válido, paso del editor y botón next existentes
- Produces: PlanEditor mantiene props, navegación de tres pasos, query field y reglas de guardado. PayPanel conserva sus destinos independientes.

- [ ] **Step 1: Escribir la prueba roja · T11**. Añadir a pay-plan.spec.ts antes de avanzar en el primer paso, con el campo income ya cumplimentado. Medir en escritorio y restaurar viewport.

```ts
await page.setViewportSize({ width: 1440, height: 900 });
const a = await income.boundingBox(),
  b = await next.boundingBox();
expect(b!.y - a!.y - a!.height).toBeLessThanOrEqual(96);
await page.setViewportSize({ width: 390, height: 844 });
await expect(next).toBeInViewport();
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/pay-plan.spec.ts --workers=1`. FAIL esperado. Continuar queda anclado al extremo inferior del monitor.
- [ ] **Step 3: Implementar el cambio mínimo**. Sustituir mt-auto en el pie del editor por espacio de flujo desde 1000 px. Mantener control alcanzable con teclado en móvil, cancelación y foco de edición por campo. Ocultar Ajustes del plan sin plan si duplica Configurar quincena.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/pay-plan.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R11**. Aplicar la matriz R al flujo «Compactar configuración y edición del plan». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- src/components/plan-editor.tsx src/components/pay-panel.tsx src/app/globals.css e2e/pay-plan.spec.ts
git commit -m "refactor: compacta el editor de quincena"
```

### Task 12: Reorganizar ajustes

**Files:**

- Modify: `src/app/[lang]/(app)/settings/page.tsx`
- Modify: `src/components/currency-settings.tsx`
- Modify: `src/app/globals.css`
- Modify: `src/i18n/dictionaries/es.ts`
- Modify: `src/i18n/dictionaries/en.ts`
- Test: `e2e/workspace.spec.ts`

**Interfaces:**

- Consumes: Settings(), signOut, preferencias, exportación y versión existentes
- Produces: Mantener las acciones y sus URLs. Orden de lectura y de teclado idénticos entre tamaños.

- [ ] **Step 1: Escribir la prueba roja · T12**. En workspace.spec.ts al entrar en Ajustes y antes de simular una actualización.

```ts
const logout = page.getByRole("button", { name: "Cerrar sesión" });
await expect(logout).toBeVisible();
expect(
  await logout.evaluate((el) =>
    Boolean(
      document
        .querySelector('a[href*="/settings/export"]')!
        .compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
    ),
  ),
).toBe(true);
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/workspace.spec.ts --workers=1`. FAIL esperado. Cerrar sesión aparece antes de Exportar.
- [ ] **Step 3: Implementar el cambio mínimo**. Ordenar en el DOM preferencias, notificaciones, voz, datos, instalación y versión, cuenta y cierre. Revisar grid-auto-flow:dense. Acortar moneda dejando explícito que los importes no se convierten.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/workspace.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R12**. Aplicar la matriz R al flujo «Reorganizar ajustes». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- 'src/app/[lang]/(app)/settings/page.tsx' src/components/currency-settings.tsx src/app/globals.css src/i18n/dictionaries/es.ts src/i18n/dictionaries/en.ts e2e/workspace.spec.ts
git commit -m "refactor: ordena preferencias y separa cierre de sesión"
```

## P3 · Pulido final

### Task 13: Eliminar grupos vacíos y fechas repetidas

**Files:**

- Modify: `src/app/[lang]/(app)/plan/tasks/task-list.tsx`
- Modify: `src/components/agenda.tsx`
- Test: `e2e/guide.spec.ts`
- Test: `e2e/agenda.spec.ts`

**Interfaces:**

- Consumes: later, finished, paid y agrupación por día de Agenda
- Produces: TaskList y Agenda preservan props, conteos, controles y estado de grupos poblados.

- [ ] **Step 1: Escribir la prueba roja · T13**. En agenda.spec.ts al entrar en tareas y después en la agenda, antes del adelanto. Incluir un pago sin categoría y verificar que el grupo mantiene la fecha.

```ts
await expect(
  page
    .locator("details summary:visible")
    .filter({ hasText: /(?:Completadas|Registrados)\s*·\s*0$/ }),
).toHaveCount(0);
const rows = page.locator(".v4-row:visible");
await expect(rows.first()).toBeVisible();
await expect(
  rows.locator("small").filter({ hasText: /^\d{1,2}\s+\p{L}{3,}/u }),
).toHaveCount(0);
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/guide.spec.ts e2e/agenda.spec.ts --workers=1`. FAIL esperado. Se muestran grupos de cero elementos.
- [ ] **Step 3: Implementar el cambio mínimo**. Renderizar details solo si hay filas. Bajo una fecha común conservar la categoría y quitar el fallback de fecha repetida. Mantener la fecha accesible mediante el encabezado del grupo. Conservar estado vacío y acción Nuevo pago.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/guide.spec.ts e2e/agenda.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R13**. Aplicar la matriz R al flujo «Eliminar grupos vacíos y fechas repetidas». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- 'src/app/[lang]/(app)/plan/tasks/task-list.tsx' src/components/agenda.tsx e2e/guide.spec.ts e2e/agenda.spec.ts
git commit -m "refactor: limpia grupos y fechas de la agenda"
```

### Task 14: Simplificar acceso y recuperación de contraseña

**Files:**

- Modify: `src/app/[lang]/login/login-form.tsx`
- Modify: `src/app/[lang]/reset-password/new-password-form.tsx`
- Modify: `src/i18n/dictionaries/es.ts`
- Modify: `src/i18n/dictionaries/en.ts`
- Test: `e2e/workspace.spec.ts`
- Test: `e2e/auth.spec.ts`

**Interfaces:**

- Consumes: mode, #email, #password, name="confirm", reglas de autenticación y sesión existentes
- Produces: LoginForm y NewPasswordForm conservan acciones y validaciones. Ayuda con id password-min para alta y nueva contraseña.

- [ ] **Step 1: Escribir la prueba roja · T14**. En auth.spec.ts comprobar alta ES/EN y en workspace.spec.ts visitar /es/reset-password autenticado al terminar. R5 incluye 320×568 y texto al 125 %.

```ts
const passwordField = page.locator("input[name=password]");
await passwordField.fill("1234567");
await expect(passwordField).toHaveAttribute("aria-describedby", /password-min/);
await expect(page.locator("#password-min")).toContainText("8");
expect(await passwordField.evaluate((e: HTMLInputElement) => e.minLength)).toBe(
  8,
);
```

- [ ] **Step 2: Confirmar el fallo**. Ejecutar `npm run test:e2e -- e2e/workspace.spec.ts e2e/auth.spec.ts --workers=1`. FAIL esperado. La pista desaparece al escribir.
- [ ] **Step 3: Implementar el cambio mínimo**. Conservar Entrar como única acción primaria del acceso. Registro, enlace y recuperación mantienen sus rutas y correo compartido. Mostrar mínimo fuera del placeholder solo en alta y restablecimiento. Conservar confirmación, errores, foco y la política actual de inicio de sesión.
- [ ] **Step 4: Comprobar el resultado**. Ejecutar `npm run test:e2e -- e2e/workspace.spec.ts e2e/auth.spec.ts --workers=1`. PASS de las aserciones nuevas y previas.
- [ ] **Step 5: Validar R14**. Aplicar la matriz R al flujo «Simplificar acceso y recuperación de contraseña». Adjuntar evidencia móvil, tablet y desktop sin recortes, con los controles utilizables.
- [ ] **Step 6: Confirmar la entrega aislada**.

```bash
git add -- 'src/app/[lang]/login/login-form.tsx' 'src/app/[lang]/reset-password/new-password-form.tsx' src/i18n/dictionaries/es.ts src/i18n/dictionaries/en.ts e2e/workspace.spec.ts e2e/auth.spec.ts
git commit -m "refactor: simplifica acceso y mantiene la ayuda de contraseña"
```

## Cierre por lote

- [ ] Tras T4, T12 y T14 ejecutar `git diff --check && npm run lint && npm run typecheck && npm test`. Resultado esperado: salida 0, sin pruebas fallidas ni errores nuevos.
- [ ] Detener el servidor de desarrollo de prueba y ejecutar `npm run build` con variables públicas locales. Esperar compilación y generación de rutas correctas.
- [ ] Ejecutar `npm run start -- -H 127.0.0.1 -p 3377`. En la terminal de pruebas ejecutar `npm run test:e2e -- --workers=1`. Resultado esperado: cero fallos y sin omitir los flujos afectados. Ajustar el tiempo por escenario si la matriz lo exige, sin ocultar errores de interacción.
- [ ] Comparar la evidencia contra los criterios del documento de alcance. Incluir Inicio, Movimientos, Categorías, Mi plan, edición, Presupuesto, Créditos, Ahorros, Tareas, Agenda, Informe, Ajustes, acceso, restablecimiento y Sin conexión. Comprobar que el historial sigue accesible y que simular no registra transacciones.
- [ ] Entregar los resultados por lote y dispositivo. Detener únicamente los procesos de prueba propios. No publicar ni enviar cambios de datos en esta etapa.
