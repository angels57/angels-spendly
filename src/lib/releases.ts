export const releases = [
  {
    version: "1.1.0",
    es: "Registra préstamos, abonos y cobros desde Inicio y consulta los vencimientos en tu plan quincenal. Activa el modo sin conexión en Ajustes para consultar tu saldo y registrar movimientos que se sincronizan al recuperar la señal.",
    en: "Record personal loans, repayments and collections from Home and see due dates in your pay period plan. Enable offline mode in Settings to check your balance and record transactions that sync when you reconnect.",
  },
  {
    version: "1.0.0",
    es: "Validación de cálculos financieros, accesibilidad, rendimiento y recuperación de la conexión.",
    en: "Financial calculations, accessibility, performance and reconnection tested.",
  },
  {
    version: "0.9.1",
    es: "El asistente distingue un faltante de un exceso de presupuesto. Informes más legibles y formularios compactos.",
    en: "Clearer cash and budget warnings, more readable reports and compact forms.",
  },
  {
    version: "0.9.0",
    es: "Proyecciones claras, informes centrados en el gasto y navegación simplificada en todos los tamaños.",
    en: "Clearer projections, spending-first reports and simpler navigation across screen sizes.",
  },
  {
    version: "0.8.0",
    es: "Pagos antes del cobro, primer faltante estimado y comparación al aplazar compras.",
    en: "Bills before payday, first estimated shortfall and purchase deferral comparisons.",
  },
  {
    version: "0.7.0",
    es: "Límite diario, ajustes para proteger tu ahorro y cambios semanales por categoría.",
    en: "Daily limits, savings protection scenarios and weekly changes by category.",
  },
  {
    version: "0.6.0",
    es: "Proyección al próximo sueldo, alertas de presupuesto, simulación de compras, ahorro y resumen semanal.",
    en: "Payday projections, budget alerts, purchase simulation, savings ideas and weekly reviews.",
  },
  {
    version: "0.5.0",
    es: "Seguimiento por categoría, capital pendiente, metas de ahorro y cierre quincenal con sugerencias de Spendly.",
    en: "Category tracking, principal reviews, savings goals and pay period reports with Spendly suggestions.",
  },
  {
    version: "0.4.0",
    es: "Tareas inteligentes, agenda de pagos y vinculación de adelantos.",
    en: "Smart tasks, payment calendar and matching early payments.",
  },
  {
    version: "0.3.0",
    es: "Inicio minimalista con gastos, saldo actual y una sugerencia personalizada según tus prioridades.",
    en: "A simpler home with spending, current balance and one prioritized suggestion.",
  },
  {
    version: "0.2.0",
    es: "Vista de escritorio, revisión de ingresos sin categoría e historial de versiones.",
    en: "Desktop layout, uncategorized income review and version history.",
  },
  {
    version: "0.1.0",
    es: "Resumen unificado de gastos y porcentaje de ingresos consumidos.",
    en: "Unified spending summary and share of income spent.",
  },
] as const;

export function isNewer(candidate: string, installed: string) {
  if (!/^\d+\.\d+\.\d+$/.test(candidate)) return false;
  const current = installed.split(".").map(Number);
  for (const [index, part] of candidate.split(".").entries()) {
    const delta = Number(part) - current[index];
    if (delta !== 0) return delta > 0;
  }
  return false;
}
