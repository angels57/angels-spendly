# Monai sin conexión · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo** — Registrar movimientos y recuperar el inicio tras cerrar la aplicación sin internet, con sincronización verificable.

**Arquitectura** — Una instantánea confirmada y una cola durable alimentan la misma vista en línea y sin red. Supabase confirma cada UUID y el cliente elimina su copia pendiente solo al recibir una instantánea que ya lo contiene.

**Tecnologías** — Next.js 16, React, TypeScript, Dexie, IndexedDB, Supabase, Vitest y Playwright.

**Diseño** — [Leer antes de ejecutar](../specs/2026-12-30-monai-offline.md).

## Restricciones globales

- Next.js 16, React, TypeScript, Supabase, Dexie, dexie-react-hooks y el service worker existente. Sin servicio externo nuevo.
- Importes enteros en centavos. Cada operación conserva UUID, usuario, lista, moneda y fecha local de captura.
- Solo texto de interfaz en los diccionarios ES y EN. Mantener el flujo actual en equipos sin modo local.
- Caché pública solo para interfaz estática. Separar datos por usuario y lista en IndexedDB. Nunca guardar secretos, tokens ni páginas privadas en Cache Storage.
- Un préstamo cambia el efectivo y la deuda, sin sumarse a ingresos ni gastos. Una cuenta por cobrar futura nunca aumenta el disponible de hoy.
- Una única vía de envío por operación. El servidor verifica sesión, permisos, contenido y duplicados.
- Probar únicamente con Supabase local. Publicación y migraciones de producción quedan fuera del plan.

Trabajar desde `web/`. Leer AGENTS.md y las guías locales de Next.js sobre Route Handlers y caché antes de programar. Mantener juntos los cambios de cada tarea. Las rutas con corchetes requieren comillas en zsh. Las tareas 1 a 6 integran la captura y la lectura con la app abierta. Las tareas 7 y 8 habilitan y verifican la reapertura. Mantener desactivada la opción pública hasta completar ambas fases.

## Puntos de revisión

- Almacenamiento lleno conserva el formulario y evita una confirmación falsa (1 y 6).
- Cambio de fecha entre captura y envío conserva el día original (2).
- Una respuesta perdida o dos pestañas producen un solo cargo (3 y 4).
- Otra cuenta en el mismo dispositivo no ve ni envía datos ajenos (5).
- Una actualización interrumpida deja disponible la interfaz instalada (7 y 8).

## Mapa de archivos

- **1. Cola persistente** · `src/lib/offline/model.ts`, `src/lib/offline/store.ts`
- **2. Recepción idempotente y fecha original** · `src/app/api/offline/route.ts`, `src/lib/offline/accept.ts`, `supabase/migrations/20261231000100_offline_receipts.sql`, `supabase/tests/offline.sql`
- **3. Inicio coherente y conciliación** · `src/lib/offline/snapshot.ts`, `src/lib/offline/project.ts`, `src/app/api/offline/home/route.ts`, `supabase/migrations/20261231000200_offline_home.sql`
- **4. Sincronización recuperable** · `src/lib/offline/sync.ts`, `src/components/offline-sync.tsx`
- **5. Privacidad y cierre de sesión** · `src/lib/offline/session.ts`, `src/components/offline-settings.tsx`
- **6. Registro y saldo inmediato** · `src/components/offline-home.tsx`, `src/components/offline-queue.tsx`, `src/lib/offline/submit.ts`
- **7. Arranque en frío** · `src/components/offline-bootstrap.tsx`, `scripts/offline-shell.mjs`

## Convenciones de prueba

Crear `src/lib/offline/fixtures.test-support.ts` en la tarea 1 con dos ámbitos a y b, UUID estables, moneda COP y fecha 2027-01-01. Definir op como gasto de 100, friday como préstamo recibido de 500, payment como abono de 200 dependiente de loan = friday. Usar import "fake-indexeddb/auto" antes de Dexie. En la tarea 3 añadir base1000, expense100, borrow500, pay200 y confirmed según el ejemplo del diseño. Cada prueba empieza con una base vacía. En pruebas del servidor usar un usuario local uid, sin claves privilegiadas en el cliente.

### Tarea 1 · Cola persistente

**Crear** `src/lib/offline/model.ts`, `src/lib/offline/store.ts`, `src/lib/offline/fixtures.test-support.ts`

**Modificar** `package.json`, `package-lock.json`

**Interfaz** Expone `enqueue(scope: Scope, op: Operation): Promise<void> y pending(scope: Scope): Promise<Operation[]>`.

- [ ] Ejecutar `npm install dexie dexie-react-hooks` y `npm install -D fake-indexeddb`. Verificar el lockfile.
- [ ] Escribir en `src/lib/offline/store.test.ts` la prueba «Cola persistente».

```ts
await enqueue(a, op);
db.close();
expect(await pending(a)).toEqual([op]);
expect(await pending(b)).toEqual([])
```

- [ ] Ejecutar `npx vitest run src/lib/offline/store.test.ts`. Esperar fallo por contrato ausente.
- [ ] Definir Scope = {userId:string,listId:string,currency:CurrencyCode} y Operation = {id:string,scope:Scope,day:string,createdAt:number,dependsOn?:string} unido a {type:"tx",input:TransactionInput,source:"text"|"voice"|"manual"} o {type:"loan",input:Entry}.
- [ ] Para abrir un préstamo usar id como ID del préstamo.
- [ ] En Dexie v1 guardar outbox, snapshots y control.
- [ ] Clave compuesta de usuario, lista e id.
- [ ] Añadir estado, intentos, nextAt y leaseUntil.
- [ ] Insertar dentro de una transacción y rechazar un mismo UUID con contenido distinto.
- [ ] Simular QuotaExceededError y verificar rechazo sin mostrar éxito ni limpiar el borrador.
- [ ] Repetir `npx vitest run src/lib/offline/store.test.ts` y exigir todas las pruebas verdes.
- [ ] Revisar el diff y registrar solo los cambios de esta tarea con `git add -- 'src/lib/offline/model.ts' 'src/lib/offline/store.ts' 'src/lib/offline/fixtures.test-support.ts' 'package.json' 'package-lock.json' 'src/lib/offline/store.test.ts'` y `git commit -m "offline: Cola persistente"`.

### Tarea 2 · Recepción idempotente y fecha original

**Crear** `src/app/api/offline/route.ts`, `src/lib/offline/accept.ts`, `supabase/migrations/20261231000100_offline_receipts.sql`, `supabase/tests/offline.sql`

**Modificar** `src/lib/supabase/database.types.ts`

**Interfaz** Usa Operation y Scope de 1. Expone `accept(userId:string, op:Operation): Promise<Receipt> con Receipt = {id:string,status:"accepted"|"duplicate"|"conflict"|"invalid"}`.

- [ ] Escribir en `src/lib/offline/accept.test.ts` la prueba «Recepción idempotente y fecha original».

```ts
expect((await accept(uid, friday)).status).toBe("accepted");
expect((await accept(uid, friday)).status).toBe("duplicate")
```

- [ ] Ejecutar `npx vitest run src/lib/offline/accept.test.ts`. Esperar fallo por contrato ausente.
- [ ] POST /api/offline recibe una operación JSON.
- [ ] Comprobar origen, sesión Supabase, lista activa, moneda, permisos y Zod antes de escribir.
- [ ] Devolver 401 sin sesión, 403 para otro ámbito, 409 por conflicto, 422 por datos inválidos y 503 en fallo temporal.
- [ ] Usar RPC autenticada con search_path vacío, recibo privado único por usuario y UUID, comparación de contenido y escritura atómica.
- [ ] Reutilizar validaciones de transactions, sameTransaction y personal_entry.
- [ ] Extraer el núcleo de préstamos a función privada para aceptar fechas pasadas sin cambiar la ruta online.
- [ ] Validar apertura anterior al abono, vencimiento desde apertura y saldo bajo bloqueo.
- [ ] Conservar input.date para gastos y day para préstamos.
- [ ] Emitir alerta de presupuesto solo en primera inserción.
- [ ] Ejecutar supabase migration up --local y psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/offline.sql contra la base local. En BEGIN y ROLLBACK probar viernes a lunes, UUID alterado, otra cuenta, sobrepago simultáneo y pago anterior a apertura. Exigir un único cargo y fecha del viernes.
- [ ] Repetir `npx vitest run src/lib/offline/accept.test.ts` y exigir todas las pruebas verdes.
- [ ] Revisar el diff y registrar solo los cambios de esta tarea con `git add -- 'src/app/api/offline/route.ts' 'src/lib/offline/accept.ts' 'supabase/migrations/20261231000100_offline_receipts.sql' 'supabase/tests/offline.sql' 'src/lib/supabase/database.types.ts' 'src/lib/offline/accept.test.ts'` y `git commit -m "offline: Recepción idempotente y fecha original"`.

### Tarea 3 · Inicio coherente y conciliación

**Crear** `src/lib/offline/snapshot.ts`, `src/lib/offline/project.ts`, `src/app/api/offline/home/route.ts`, `supabase/migrations/20261231000200_offline_home.sql`

**Modificar** `src/lib/supabase/database.types.ts`, `src/lib/offline/fixtures.test-support.ts`

**Interfaz** Usa Scope y Operation de 1 y recibos de 2. Expone `getSnapshot(scope:Scope, ids:string[]): Promise<Snapshot>, project(base:Snapshot, ops:Operation[]): View y reconcile(base:Snapshot): Promise<void>`.

- [ ] Escribir en `src/lib/offline/project.test.ts` la prueba «Inicio coherente y conciliación».

```ts
expect(project(base1000,[expense100,borrow500,pay200])).toMatchObject({balanceCents:120000,pendingCount:3});
expect(project(confirmed,[borrow500]).balanceCents).toBe(120000)
```

- [ ] Ejecutar `npx vitest run src/lib/offline/project.test.ts`. Esperar fallo por contrato ausente.
- [ ] Usar POST /api/offline/home con Cache-Control no-store.
- [ ] Leer en una única instantánea SQL los recibos de ids, saldo con apertura y bolsillos, categorías, últimos 30 movimientos, préstamos y abonos, vencimientos y periodo.
- [ ] Validar el ámbito con la sesión.
- [ ] Snapshot incluye scope, fetchedAt, asOf, balanceCents, recent, categories, loans, dues, period, acknowledgedIds.
- [ ] View añade pendingCount y los totales proyectados.
- [ ] Aplicar en orden solo operaciones válidas sin recibo, usando cashFlow, outstanding y commitments.
- [ ] Respetar moneda y ancla de cash-dashboard.tsx.
- [ ] Retirar confirmados y sustituir base en una sola transacción Dexie, descartando respuestas antiguas.
- [ ] Probar una operación confirmada fuera de los últimos 30 registros, moneda secundaria, cliente sin ancla y saldo confirmado con bolsillos. Verificar paridad exacta con dashboardData al vaciar la cola.
- [ ] Repetir `npx vitest run src/lib/offline/project.test.ts` y exigir todas las pruebas verdes.
- [ ] Revisar el diff y registrar solo los cambios de esta tarea con `git add -- 'src/lib/offline/snapshot.ts' 'src/lib/offline/project.ts' 'src/app/api/offline/home/route.ts' 'supabase/migrations/20261231000200_offline_home.sql' 'src/lib/supabase/database.types.ts' 'src/lib/offline/fixtures.test-support.ts' 'src/lib/offline/project.test.ts'` y `git commit -m "offline: Inicio coherente y conciliación"`.

### Tarea 4 · Sincronización recuperable

**Crear** `src/lib/offline/sync.ts`, `src/components/offline-sync.tsx`

**Modificar** `src/components/pwa.tsx`

**Interfaz** Usa cola de 1, recepción de 2 y conciliación de 3. Expone `drain(scope:Scope): Promise<void> y retry(scope:Scope,id:string): Promise<void>`.

- [ ] Escribir en `src/lib/offline/sync.test.ts` la prueba «Sincronización recuperable».

```ts
await Promise.all([drain(a),drain(a)]);
expect(sentIds).toEqual([loan.id,payment.id]);
expect(await pending(a)).toEqual([])
```

- [ ] Ejecutar `npx vitest run src/lib/offline/sync.test.ts`. Esperar fallo por contrato ausente.
- [ ] Usar pending, POST /api/offline y getSnapshot.
- [ ] Reclamar cada envío con un arrendamiento Dexie de 30 s en transacción, timeout de red de 15 s y orden por createdAt.
- [ ] Esperar recibo del préstamo padre antes del abono.
- [ ] Reintentar red, 429 y 5xx a 2, 5, 15, 30 y 60 s con tope de 60 s.
- [ ] Pausar 401 y 403, aislar 409 y 422 con sus dependientes y continuar operaciones independientes.
- [ ] Tras aceptación conservar operación hasta reconcile.
- [ ] Activar al montar, online, visibilitychange visible y reintento manual.
- [ ] Enviar con fetch y evitar reintentos paralelos de Server Actions.
- [ ] Con temporizadores falsos perder la respuesta después del commit, cerrar la pestaña y reabrir tras 31 s. Exigir el mismo UUID, un cargo y cero duplicados. Probar 401, 409 y 503 por separado.
- [ ] Repetir `npx vitest run src/lib/offline/sync.test.ts` y exigir todas las pruebas verdes.
- [ ] Revisar el diff y registrar solo los cambios de esta tarea con `git add -- 'src/lib/offline/sync.ts' 'src/components/offline-sync.tsx' 'src/components/pwa.tsx' 'src/lib/offline/sync.test.ts'` y `git commit -m "offline: Sincronización recuperable"`.

### Tarea 5 · Privacidad y cierre de sesión

**Crear** `src/lib/offline/session.ts`, `src/components/offline-settings.tsx`

**Modificar** `src/app/[lang]/(app)/settings/page.tsx`, `src/components/pwa.tsx`, `src/i18n/dictionaries/es.ts`, `src/i18n/dictionaries/en.ts`

**Interfaz** Usa store de 1 y getSnapshot de 3. Expone `activate(scope:Scope): Promise<void>, lock(): Promise<void> y forget(scope:Scope, discard:boolean): Promise<void>`.

- [ ] Escribir en `src/lib/offline/session.test.ts` la prueba «Privacidad y cierre de sesión».

```ts
await enqueue(a,op);
await expect(forget(a,false)).rejects.toThrow();
await lock();
expect(await pending(a)).toHaveLength(1)
```

- [ ] Ejecutar `npx vitest run src/lib/offline/session.test.ts`. Esperar fallo por contrato ausente.
- [ ] Activar solo tras consentimiento y primera instantánea válida.
- [ ] Solicitar navigator.storage.persist si existe.
- [ ] Registrar ámbito activo y generación en control.
- [ ] Al cambiar cuenta, bloquear antes de dibujar o enviar.
- [ ] BroadcastChannel e invalidación de generación evitan que otra pestaña restaure datos viejos.
- [ ] Al salir interceptar el formulario signOut, mostrar total pendiente y opciones sincronizar, cancelar o descartar.
- [ ] Borrar primero los datos locales autorizados y después cerrar sesión.
- [ ] En 401 bloquear sin purgar.
- [ ] Reanudar solo con la misma identidad verificada.
- [ ] Simular cierre en dos pestañas, una respuesta tardía y acceso posterior de B. Exigir cero datos de A visibles y cero envíos bajo B.
- [ ] Repetir `npx vitest run src/lib/offline/session.test.ts` y exigir todas las pruebas verdes.
- [ ] Revisar el diff y registrar solo los cambios de esta tarea con `git add -- 'src/lib/offline/session.ts' 'src/components/offline-settings.tsx' 'src/app/[lang]/(app)/settings/page.tsx' 'src/components/pwa.tsx' 'src/i18n/dictionaries/es.ts' 'src/i18n/dictionaries/en.ts' 'src/lib/offline/session.test.ts'` y `git commit -m "offline: Privacidad y cierre de sesión"`.

### Tarea 6 · Registro y saldo inmediato

**Crear** `src/components/offline-home.tsx`, `src/components/offline-queue.tsx`, `src/lib/offline/submit.ts`

**Modificar** `src/app/[lang]/(app)/page.tsx`, `src/components/dashboard-feed.tsx`, `src/components/quick-add.tsx`, `src/components/manual-add.tsx`, `src/components/personal-loans.tsx`, `src/components/cash-view.tsx`, `src/components/pwa.tsx`, `src/i18n/dictionaries/es.ts`, `src/i18n/dictionaries/en.ts`

**Interfaz** Usa contratos de 1 a 5. Expone `submit(scope:Scope, op:Operation): Promise<"queued"> y OfflineHome({scope}:{scope:Scope})`.

- [ ] Escribir en `src/lib/offline/submit.test.ts` la prueba «Registro y saldo inmediato».

```ts
expect(await submit(a,expense100)).toBe("queued");
expect(project(base1000,await pending(a)).balanceCents).toBe(90000)
```

- [ ] Ejecutar `npx vitest run src/lib/offline/submit.test.ts`. Esperar fallo por contrato ausente.
- [ ] Reutilizar parseExpense y parsePersonal con fecha local actual.
- [ ] Con modo activado usar enqueue antes de cerrar el formulario, después lanzar drain.
- [ ] Sin activación conservar la ejecución actual.
- [ ] Alimentar saldo, deuda, categorías y movimientos con useLiveQuery y project.
- [ ] Evitar duplicar filas con useOptimistic.
- [ ] Mostrar hora del saldo, contador, reintento, conflicto y descarte confirmado solo de rechazos definitivos.
- [ ] Distinguir dos préstamos de igual nombre.
- [ ] Con periodo caducado pedir fecha explícita.
- [ ] Deshabilitar acciones no disponibles y ofrecer texto si falla la voz.
- [ ] Verificar entrada rápida, manual, cobro, abono y liquidación sin red. Asegurar que una escritura fallida conserva el texto y que un rechazo recalcula el saldo.
- [ ] Repetir `npx vitest run src/lib/offline/submit.test.ts` y exigir todas las pruebas verdes.
- [ ] Revisar el diff y registrar solo los cambios de esta tarea con `git add -- 'src/components/offline-home.tsx' 'src/components/offline-queue.tsx' 'src/lib/offline/submit.ts' 'src/app/[lang]/(app)/page.tsx' 'src/components/dashboard-feed.tsx' 'src/components/quick-add.tsx' 'src/components/manual-add.tsx' 'src/components/personal-loans.tsx' 'src/components/cash-view.tsx' 'src/components/pwa.tsx' 'src/i18n/dictionaries/es.ts' 'src/i18n/dictionaries/en.ts' 'src/lib/offline/submit.test.ts'` y `git commit -m "offline: Registro y saldo inmediato"`.

### Tarea 7 · Arranque en frío

**Crear** `src/components/offline-bootstrap.tsx`, `scripts/offline-shell.mjs`, `scripts/offline-shell.d.mts`

**Modificar** `src/app/[lang]/offline/page.tsx`, `public/sw.js`, `package.json`, `src/components/pwa.tsx`, `src/components/offline-settings.tsx`

**Interfaz** Usa activate de 5 y OfflineHome de 6. Expone `prepareShell(locale:"es"|"en"): Promise<boolean> y OfflineBootstrap() y cacheable(path:string): boolean en scripts/offline-shell.mjs`.

- [ ] Escribir en `src/lib/offline/shell.test.ts` la prueba «Arranque en frío».

```ts
expect(cacheable("/api/offline/home")).toBe(false);
expect(cacheable("/es/offline")).toBe(true);
expect(cacheable("/es")).toBe(false)
```

- [ ] Ejecutar `npx vitest run src/lib/offline/shell.test.ts`. Esperar fallo por contrato ausente.
- [ ] Generar tras next build un manifiesto versionado con dependencias transitivas de la interfaz offline, JS, CSS, fuentes e iconos.
- [ ] Precargar ambas páginas públicas con sus dependencias completas.
- [ ] Esperar confirmación del worker antes de activar la opción.
- [ ] Si una instalación falla mantener el paquete funcional anterior.
- [ ] Servir el documento local al fallar una navegación, montar OfflineHome solo con ámbito habilitado, usar recarga completa para recuperar la ruta al volver.
- [ ] Excluir HTML autenticado, RSC, API y POST de la caché.
- [ ] Mantener push existente.
- [ ] Probar cambio de versión con un chunk ausente, navegador sin service worker y apertura sin datos. Exigir interfaz anterior intacta o explicación de primera conexión.
- [ ] Repetir `npx vitest run src/lib/offline/shell.test.ts` y exigir todas las pruebas verdes.
- [ ] Revisar el diff y registrar solo los cambios de esta tarea con `git add -- 'src/components/offline-bootstrap.tsx' 'scripts/offline-shell.mjs' 'scripts/offline-shell.d.mts' 'src/app/[lang]/offline/page.tsx' 'public/sw.js' 'package.json' 'src/components/pwa.tsx' 'src/components/offline-settings.tsx' 'src/lib/offline/shell.test.ts'` y `git commit -m "offline: Arranque en frío"`.

### Tarea 8 · Validación móvil y regresión

**Crear** `e2e/offline.spec.ts`. Usar las interfaces de las tareas 1 a 7 y el patrón de cuenta temporal con limpieza de `e2e/personal.spec.ts`. Ejecutar con API_URL y SERVICE_ROLE_KEY locales, origen de prueba en 127.0.0.1 y el mismo Supabase en Next. El worker se registra solo en producción local.

- [ ] Como primer paso de la tarea 7, escribir una prueba que active el modo, espere «Listo sin conexión», cierre la pestaña y abra otra en el mismo contexto.

```ts
await context.setOffline(true)
await page.close()
const reopened = await context.newPage()
await reopened.goto("/es")
await expect(reopened.getByLabel("Nuevo gasto", {exact:true})).toBeVisible()
```

- [ ] Ejecutar `npm run build && npm run start -- --hostname 127.0.0.1 --port 3377` y en otra terminal `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3377 npx playwright test e2e/offline.spec.ts`. Confirmar fallo inicial y repetir tras la tarea 7 con una compilación nueva.
- [ ] Sembrar ingreso de 1.000 y ejecutar el ejemplo del diseño en modo avión. Reabrir antes de sincronizar y comprobar saldo 1.200, deuda 300, gasto 100 y tres pendientes.
- [ ] Restablecer red, esperar cero pendientes, verificar en Supabase un gasto, un préstamo y un pago. Reabrir otra vez y repetir la comprobación del saldo.
- [ ] Probar la liquidación desde un segundo contexto antes de sincronizar el pago. Esperar «Requiere revisión», deuda cero y saldo consistente con el servidor.
- [ ] Probar salida con pendientes, sesión caducada, cuenta B, falta de espacio y recarga tras actualización incompleta. Inspeccionar Cache Storage y exigir ausencia de respuestas financieras privadas.
- [ ] Repetir el caso principal a 390 × 844 en Chromium y WebKit y comprobar el flujo online sin activar la opción. Registrar las limitaciones del dictado y de instalación observadas.
- [ ] Ejecutar `npm run typecheck && npm run lint && npm test && npm run build`. Exigir código 0 y repetir Playwright contra el build final con `e2e/personal.spec.ts` y `e2e/offline.spec.ts`.
- [ ] Registrar con `git add -- e2e/offline.spec.ts && git commit -m "test: verify offline recovery and reconciliation"`.

## Salida segura

Si falla cualquier comprobación de importes, privacidad o reapertura, mantener desactivadas las altas de dispositivos. Conservar lectura, reintento y conciliación de colas existentes al retirar la opción. Nunca limpiar IndexedDB como parte de la actualización del worker. La entrega termina con los resultados de prueba, las migraciones locales y una revisión del diff.

