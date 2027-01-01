export const cashLabels = {
  es: {
    left: "Te queda hasta cobrar",
    short: "Te falta hasta cobrar",
    payday: (day: string) => "Cobras el " + day,
    reserved: (due: string, savings: string) =>
      "Ya aparta " + due + " de pagos y " + savings + " de ahorro.",
    payment: "Cuota",
    opening: "Base del",
    setup: "Configurar quincena",
    income: "Ingresos",
    expenses: "Gastos",
    actual: "Saldo actual",
    historyTotal: "Todo el historial hasta hoy",
    payExpenses: "Gastos de la quincena",
    monthExpenses: "Gastos del mes",
    monthly: "Resultado del mes",
    period: "Resultado de la quincena",
    difference: "Diferencia por conciliar",
    explanation:
      "Compara el resultado de la quincena con el saldo actual. Pueden diferir por el saldo inicial o por las fechas. Esta diferencia por sí sola no indica que falten gastos.",
    until: "Hasta el próximo cobro",
    savings: "Falta para tu meta de ahorro",
    pocketed: "Ya en bolsillos",
    loans: "Préstamos",
    total: "Apartado de tu saldo",
    load: "No se pudieron cargar los saldos. Vuelve a abrir Inicio.",
    history: "Categorías y meses anteriores",
  },
  en: {
    left: "Left until payday",
    short: "Short until payday",
    payday: (day: string) => "Payday " + day,
    reserved: (due: string, savings: string) =>
      "After setting aside " + due + " for bills and " + savings + " to save.",
    payment: "Payment",
    opening: "Opening balance on",
    setup: "Set up pay period",
    income: "Income",
    expenses: "Expenses",
    actual: "Current balance",
    historyTotal: "All records through today",
    payExpenses: "Pay period spending",
    monthExpenses: "Monthly spending",
    monthly: "Monthly result",
    period: "Pay period result",
    difference: "Difference to reconcile",
    explanation:
      "This compares the pay period result with your current balance. Opening balances or different dates can explain the gap. It alone does not indicate missing expenses.",
    until: "Until next payday",
    savings: "Left to reach your savings goal",
    pocketed: "Already in pockets",
    loans: "Loans",
    total: "Set aside from your balance",
    load: "Could not load balances. Reload Home.",
    history: "View categories and previous months",
  },
};

export function spendingMessage(
  expenses: number,
  income: number,
  locale: "es" | "en",
  pay: boolean,
) {
  const es = locale === "es";
  if (income <= 0)
    return es
      ? pay
        ? "No hay ingresos registrados esta quincena."
        : "No hay ingresos registrados este mes."
      : pay
        ? "No income recorded this pay period."
        : "No income recorded this month.";
  const value = new Intl.NumberFormat(es ? "es-CO" : "en-US", {
    maximumFractionDigits: 1,
  }).format((100 * expenses) / income);
  return es
    ? "Has gastado el " + value + " % de tus ingresos."
    : "You’ve spent " + value + "% of your income.";
}
