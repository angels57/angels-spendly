import type { Task, Stage } from "@/lib/pay-tasks";
type Topic = { title: string; steps: [string, string][] };
type Guide = {
  help: string;
  close: string;
  tasks: string;
  auto: string;
  manual: string;
  progress: string;
  reset: string;
  done: string;
  failed: string;
  setup: string;
  open: string;
  routine: string;
  stages: Record<Stage, string>;
  labels: Record<Task["id"], string>;
  topics: Record<string, Topic>;
};
export const guide: Record<"es" | "en", Guide> = {
  es: {
    auto: "Completada automáticamente",
    manual: "Marcada a mano",
    progress: "Registrado / meta",
    help: "Guía",
    close: "Cerrar guía",
    tasks: "Tareas de mi quincena",
    reset:
      "La lista se renueva en tu próximo cobro. Las marcas automáticas se recalculan al abrir la lista. Las demás se marcan a mano.",
    done: "Lista completa. Comprueba el cierre antes del siguiente cobro.",
    failed: "No se pudo guardar. Revisa la conexión y la quincena activa.",
    setup: "Configura tu plan para empezar",
    open: "Abrir",
    routine:
      "Cada día registra tus compras. Cada domingo revisa los topes y compara tus movimientos con el banco.",
    stages: {
      payday: "Al cobrar",
      review: "Durante la quincena",
      closing: "Antes del próximo cobro",
    },
    labels: {
      income: "Registrar el sueldo de la quincena",
      obligations: "Reservar o pagar las cuotas",
      needs: "Separar el dinero de necesidades",
      savings: "Transferir el ahorro y anotarlo en el bolsillo",
      extra: "Apartar para abonos adicionales",
      wants: "Revisar el límite de gustos",
      buffer: "Dejar libre el dinero sin asignar",
      records: "Revisar categorías y eliminar duplicados",
      limits: "Comprobar los límites mensuales",
      bank: "Conciliar los registros con el banco",
      principal: "Revisar los pagos y confirmar el capital si corresponde",
      report: "Comparar el gasto real con el plan",
      surplus: "Decidir qué hacer con el sobrante o cubrir el faltante",
    },
    topics: {
      "/": {
        title: "¿Cómo va mi presupuesto?",
        steps: [
          [
            "Gastos del mes",
            "La tarjeta muestra lo que llevas gastado en el mes y las tres categorías con más gasto. Toca una para ver sus movimientos o usa las flechas para ir a otro mes. Del 1 al 5 también verás cómo cerró el mes anterior.",
          ],
          [
            "Te queda hasta cobrar",
            "Es tu saldo menos los pagos previstos, el ahorro de la quincena y los gastos anotados con fecha futura antes del cobro. Apartar dinero en un bolsillo no cambia esa cifra. Toca la fila para ver la resta. El saldo actual parte de la base indicada y suma los ingresos menos los gastos desde esa fecha. Sin una base, incluye todo el historial.",
          ],
          [
            "Avisos",
            "Arriba solo aparece lo urgente: pagos que no cubre el saldo, vencidos o muy cercanos, y excesos del presupuesto. Los avisos no mueven dinero.",
          ],
          [
            "Antes de comprar",
            "Toca Te queda hasta cobrar y luego Simular una compra. Escribe, por ejemplo, «zapatos 300 mil». Verás si tienes el dinero y si entra en tus gustos. No se registra ningún gasto.",
          ],
          [
            "Al registrar una compra",
            "Escribe el concepto y el monto, por ejemplo «Cine 25 mil». Comprueba la categoría y la fecha. Si ya agotaste los gustos, aplaza compras opcionales.",
          ],
        ],
      },
      "/transactions": {
        title: "¿En qué se fue el dinero?",
        steps: [
          [
            "Lista o por categoría",
            "«Lista» muestra cada movimiento. «Por categoría» suma el mes y compara cada categoría con su límite. Toca una para ver sus movimientos.",
          ],
          [
            "Límite mensual",
            "En «Por categoría», toca «Límite» para cambiarlo. Es para todo el mes: no se reinicia al recibir otro cobro.",
          ],
          [
            "Revisión diaria",
            "Compara cada importe con el banco y corrige fechas o categorías equivocadas. Si ya se registró una cuota, no la anotes otra vez.",
          ],
          [
            "Cada domingo",
            "Revisa los movimientos sin categoría y los cargos repetidos. Dos importes iguales pueden corresponder a pagos distintos.",
          ],
        ],
      },
      "/plan": {
        title: "Cómo usar Mi plan",
        steps: [
          [
            "Elige una sección",
            "Presupuesto compara lo gastado con el plan. Créditos muestra el capital pendiente. Ahorros y metas reúne tus bolsillos.",
          ],
          [
            "Revisa la quincena",
            "Abre las tareas para ver qué falta. El informe compara el plan con los movimientos registrados.",
          ],
        ],
      },
      "/plan/credits": {
        title: "Controla tus créditos",
        steps: [
          [
            "Confirmar capital",
            "Abre el pago pendiente e indica el capital o el saldo posterior según el extracto. Los intereses y seguros no reducen la deuda.",
          ],
          [
            "Vincular abonos",
            "Busca el gasto ya registrado dentro del crédito. No registres la cuota dos veces.",
          ],
          [
            "Préstamos personales",
            "Lo que debes y lo que te deben está al final de esta pantalla. Ahí puedes pagar, cobrar, cambiar la fecha o borrar.",
          ],
        ],
      },
      "/plan/savings": {
        title: "Ahorros y metas",
        steps: [
          [
            "Meta de la quincena",
            "Separa el dinero en tu banco y registra el aporte. El ahorro neto suma aportes y resta retiros. El saldo inicial no cuenta como ahorro nuevo.",
          ],
          [
            "Meta del bolsillo",
            "El total acumulado incluye tu saldo inicial. Los bolsillos son virtuales.",
          ],
          [
            "Reserva para abonos",
            "Al pagar, retira lo apartado del bolsillo y registra el pago una sola vez.",
          ],
        ],
      },
      "/plan/budget": {
        title: "Cómo repartir cada cobro",
        steps: [
          [
            "Gastos de la quincena",
            "Compara los gastos registrados con lo previsto para cuotas, necesidades, gustos y abonos extra. El grupo de cada categoría se elige en Categorías. El ahorro se mide por separado.",
          ],
          [
            "Cierre y cobro",
            "El último día de la quincena es el anterior al próximo cobro. El dinero sin asignar es tu reserva para imprevistos.",
          ],
        ],
      },
      "/plan/edit": {
        title: "Configurar la quincena",
        steps: [
          [
            "Cobros",
            "Escribe el ingreso neto de un solo cobro y los dos días de pago. El día 31 se ajusta al final de cada mes.",
          ],
          [
            "Compromisos",
            "Divide los gastos mensuales entre los dos cobros y reserva con anticipación para los vencimientos. Separa el ahorro del abono extra.",
          ],
          [
            "Gustos y dinero sin asignar",
            "Selecciona solo las categorías que salen de gustos. Deja dinero sin asignar para imprevistos y evita aumentar el límite para ocultar excesos.",
          ],
        ],
      },
      "/categories": {
        title: "Configurar tus categorías",
        steps: [
          [
            "Nombre y palabras clave",
            "Las palabras clave eligen la categoría al anotar. Por ejemplo, «almuerzo» puede ir siempre a Comida.",
          ],
          [
            "Límite mensual",
            "Es opcional. Lo gastado y lo que te queda se ven en Movimientos → Por categoría.",
          ],
          [
            "Grupo del plan",
            "Decide si la categoría cuenta como necesidades, gustos, cuotas o abono extra en la quincena. Sin grupo, sus gastos salen «Fuera del plan».",
          ],
        ],
      },
      "/recurring": {
        title: "Revisar pagos programados",
        steps: [
          [
            "Próxima fecha",
            "Comprueba importe, frecuencia y fecha de vencimiento. Un recurrente crea un registro en Spendly, no una transferencia bancaria.",
          ],
          [
            "El día del pago",
            "Verifica el cargo real antes de añadirlo de nuevo. Al terminar un préstamo, confirma el saldo con el banco y finaliza la regla.",
          ],
        ],
      },
      "/settings": {
        title: "Preparar tus recordatorios",
        steps: [
          [
            "Avisos del presupuesto",
            "Activa las notificaciones en cada dispositivo. Si queda el 20 % o menos para gustos, revisa cuántos días faltan para cobrar.",
          ],
          [
            "Ahorro y créditos",
            "Antes de cobrar confirma si puedes completar el aporte. Cuando llegue un aviso de cuota, verifica fondos y revisa el extracto después del pago.",
          ],
          [
            "Privacidad y moneda",
            "Oculta los montos en la pantalla de bloqueo si lo prefieres. Los totales del plan usan la moneda principal de tu lista.",
          ],
        ],
      },
      "/plan/report": {
        title: "Leer el cierre quincenal",
        steps: [
          [
            "Real menos presupuesto",
            "Un valor positivo en gastos significa que superaste el límite. En ingresos o ahorro significa que superaste la meta. Abre cada grupo para ver sus categorías.",
          ],
          [
            "Cuotas mensuales",
            "Si apartas $380.000 por cobro y pagas $760.000 de una vez, compara ambas quincenas antes de concluir que gastaste de más.",
          ],
          [
            "Flujo neto",
            "Del ingreso se restan gastos, ahorro neto y reservas netas. El dinero sin asignar del plan es una previsión. Los gastos fuera del plan son de categorías sin grupo.",
          ],
          [
            "Cierres anteriores",
            "Usa las flechas para comparar períodos. Una comparación de referencia usa el primer plan disponible. Las correcciones posteriores actualizan los gastos.",
          ],
        ],
      },
      "/plan/tasks": {
        title: "Seguir tus metas",
        steps: [
          [
            "Al cobrar",
            "Solo los ingresos de la categoría Sueldo o sus equivalentes cuentan para la meta salarial. Usa Primas y bonificaciones para pagos extra y Otros ingresos para los demás. Los informes suman todos los ingresos. Los abonos extra incluyen la reserva neta para deuda. Al usarla, registra el retiro y el pago para evitar duplicados.",
          ],
          [
            "Antes del cierre",
            "El capital se completa cuando todos los pagos vinculados tienen capital confirmado. Corrige los movimientos para actualizar las marcas automáticas. Las manuales se conservan hasta que las desmarques. El siguiente cobro inicia otra lista y conserva los registros de las quincenas anteriores.",
          ],
        ],
      },
    },
  },
  en: {
    auto: "Completed automatically",
    manual: "Checked manually",
    progress: "Recorded / goal",
    help: "Guide",
    close: "Close guide",
    tasks: "Pay period checklist",
    reset:
      "A new list starts on payday. Automatic checks refresh when you open the list. Check other items manually.",
    done: "Checklist complete. Review your closing report before payday.",
    failed: "Could not save. Check your connection and the current pay period.",
    setup: "Set up your plan to get started",
    open: "Open",
    routine:
      "Log purchases daily. Each Sunday, check limits and reconcile entries with your bank.",
    stages: {
      payday: "On payday",
      review: "During the pay period",
      closing: "Before the next paycheck",
    },
    labels: {
      income: "Record your salary",
      obligations: "Reserve or pay installments",
      needs: "Set aside essentials",
      savings: "Transfer savings and record the deposit in a pocket",
      extra: "Reserve extra loan payments",
      wants: "Check your fun money limit",
      buffer: "Keep the unassigned money available",
      records: "Review categories and remove duplicates",
      limits: "Check monthly limits",
      bank: "Reconcile entries with your bank",
      principal: "Review payments and confirm principal if applicable",
      report: "Compare actual spending against the plan",
      surplus: "Allocate any surplus or cover a shortfall",
    },
    topics: {
      "/": {
        title: "How is my budget tracking?",
        steps: [
          [
            "Monthly spending",
            "The card shows what you have spent this month and your three largest categories. Tap one to see its transactions, or use the arrows to change month. From the 1st to the 5th you also see how last month closed.",
          ],
          [
            "Left until payday",
            "It is your balance minus bills due, this period’s savings and expenses dated before payday. Moving money into a pocket does not change it. Tap the row to see the sum. Your balance includes the opening amount plus income minus expenses since that date. Without an opening amount it covers all records.",
          ],
          [
            "Alerts",
            "Only what is urgent appears at the top: bills your balance cannot cover, overdue or very near payments, and overspending. Alerts never move money.",
          ],
          [
            "Before you buy",
            "Tap Left until payday, then Simulate a purchase. Type for example “shoes 100”. You will see whether you have the money and whether it fits your fun money. Nothing is recorded.",
          ],
          [
            "Log purchases",
            "Enter the amount and description, then verify the category and date. Postpone optional purchases when the budget runs out.",
          ],
        ],
      },
      "/transactions": {
        title: "Where did my money go?",
        steps: [
          [
            "List or by category",
            "“List” shows every transaction. “By category” adds up the month and compares each category with its limit. Tap one to see its transactions.",
          ],
          [
            "Monthly limit",
            "In “By category”, tap “Limit” to change it. It covers the whole month: another paycheck does not reset it.",
          ],
          [
            "Daily check",
            "Compare amounts and dates with your bank. Check scheduled entries before adding a payment twice.",
          ],
          [
            "Weekly review",
            "Verify uncategorized entries and repeated charges before removing duplicates.",
          ],
        ],
      },
      "/plan": {
        title: "Using My plan",
        steps: [
          [
            "Choose a section",
            "Review your budget, loan balances or savings goals.",
          ],
          [
            "Check your progress",
            "Open the checklist for next steps and the report to compare spending with your plan.",
          ],
        ],
      },
      "/plan/credits": {
        title: "Track loans",
        steps: [
          [
            "Confirm principal",
            "Use the principal or balance after payment from your statement. Fees and interest do not reduce principal.",
          ],
          [
            "Link a payment",
            "Find the existing expense instead of recording it twice.",
          ],
          [
            "Personal loans",
            "What you owe and what you are owed is at the end of this page. There you can pay, collect, change the date or delete.",
          ],
        ],
      },
      "/plan/savings": {
        title: "Savings and goals",
        steps: [
          [
            "Period target",
            "Move money at your bank and record your deposits. Withdrawals reduce net savings.",
          ],
          [
            "Pocket goal",
            "The full balance includes opening funds. Pockets are virtual.",
          ],
        ],
      },
      "/plan/budget": {
        title: "Divide your paycheck",
        steps: [
          [
            "Spending",
            "Compare expenses with planned bills, needs, wants and extra payments. Choose each category’s group in Categories. Savings are tracked separately.",
          ],
          ["Closing", "The period ends the day before your next payday."],
        ],
      },
      "/plan/edit": {
        title: "Set up a pay period",
        steps: [
          [
            "Paydays",
            "Enter one net paycheck and both paydays. Day 31 adjusts to month end.",
          ],
          [
            "Commitments",
            "Split monthly expenses across both paychecks and fund upcoming bills in advance. Keep savings separate from extra payments.",
          ],
          [
            "Fun money",
            "Select only eligible categories. Keep some money unassigned for surprises and avoid raising limits to hide overspending.",
          ],
        ],
      },
      "/categories": {
        title: "Set up your categories",
        steps: [
          [
            "Name and keywords",
            "Keywords choose the category when you add an expense. For example, “lunch” can always go to Food.",
          ],
          [
            "Monthly limit",
            "It is optional. See spending and what is left in Transactions → By category.",
          ],
          [
            "Plan group",
            "Sets whether the category counts as essentials, fun money, debt payments or extra payment in your pay period. Without a group, its spending appears as “Outside the plan”.",
          ],
        ],
      },
      "/recurring": {
        title: "Check scheduled payments",
        steps: [
          [
            "Next date",
            "Check the amount, frequency and due date. Scheduling creates an entry in Spendly without moving bank funds.",
          ],
          [
            "Payment day",
            "Verify the bank charge before recording it again. After payoff, check the statement and end the rule.",
          ],
        ],
      },
      "/settings": {
        title: "Set reminders",
        steps: [
          [
            "Budget",
            "Enable notifications on each device. When 20% or less remains, check the time to payday.",
          ],
          [
            "Savings and loans",
            "Check whether you can finish saving before payday. Reserve upcoming payments and review the statement afterward.",
          ],
          [
            "Privacy",
            "Hide amounts on the lock screen if needed. Plan totals use your list’s main currency.",
          ],
        ],
      },
      "/plan/report": {
        title: "Read the closing report",
        steps: [
          [
            "Actual minus budget",
            "A positive expense difference means overspending. For income and savings it means beating your target. Expand groups to see categories.",
          ],
          [
            "Monthly payments",
            "If you reserve 380 twice and pay 760 once, compare both periods before judging the difference.",
          ],
          [
            "Cash flow",
            "Subtract expenses, net savings and net reserves from income. Spending outside the plan comes from categories without a group; it is not your plan’s unassigned money.",
          ],
          [
            "Previous reports",
            "Use the arrows to compare periods. Reference reports use the first available plan. Corrections update actuals.",
          ],
        ],
      },
      "/plan/tasks": {
        title: "Track your goals",
        steps: [
          [
            "On payday",
            "Only Salary or equivalent categories count toward the pay goal. Separate bonuses and other income. Reports include all income. Extra payments include net debt reserves. Record both the withdrawal and payment when using a reserve.",
          ],
          [
            "Before closing",
            "Confirm principal for all linked payments. Correct the underlying records to update automatic checks. Manual checks persist until cleared. Each payday starts a new list and preserves prior records.",
          ],
        ],
      },
    },
  },
};
