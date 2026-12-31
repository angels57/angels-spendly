import type { Advice } from "@/lib/home-assistant";
import type { Locale } from "./config";
import { shift } from "@/lib/period-report";
export const assistantText = {
  es: {
    name: "Sugerencia de Spendly",
    detail: "Ver detalle",
    title: "Detalle financiero",
    due: "Pagos pendientes",
    end: "Cierre",
    next: "Próximo cobro",
    show: "Mostrar cifras de esta tarjeta",
    hide: "Ocultar cifras de esta tarjeta",
  },
  en: {
    name: "Spendly suggests",
    detail: "View details",
    title: "Financial details",
    due: "Upcoming payments",
    end: "Closing date",
    next: "Next payday",
    show: "Show figures on this card",
    hide: "Hide figures on this card",
  },
};
export function adviceText(
  a: Advice,
  locale: Locale,
  today: string,
  money: (v: number) => string,
  date: (s: string) => string,
) {
  const es = locale === "es";
  const card = (title: string, body: string, cta: string, path: string) => ({
    title,
    body,
    cta,
    path,
  });
  switch (a.kind) {
    case "forecast":
      return card(
        a.budget
          ? es
            ? "Podrías superar tu presupuesto"
            : "You may exceed your budget"
          : es
            ? "Tu saldo podría quedar en negativo"
            : "Your balance may fall below zero",
        (es
          ? "Diferencia estimada antes del próximo sueldo · "
          : "Estimated gap before payday · ") + money(a.gap),
        es ? "Revisar presupuesto" : "Review budget",
        "/plan/budget",
      );
    case "shortfall":
      return card(
        es ? "Revisa tu saldo" : "Check your balance",
        a.due
          ? es
            ? "Te faltan " +
              money(a.gap) +
              " para cubrir los pagos previstos de " +
              money(a.due) +
              "."
            : "You’re " +
              money(a.gap) +
              " short of covering " +
              money(a.due) +
              " in upcoming payments."
          : es
            ? "El saldo registrado es negativo. Comprueba los ingresos y gastos recientes."
            : "Your recorded balance is negative. Check recent transactions.",
        a.due
          ? es
            ? "Revisar pagos"
            : "Review payments"
          : es
            ? "Ver movimientos"
            : "View transactions",
        a.due ? "/recurring" : "/transactions",
      );
    case "overdue": {
      const many = a.count > 1;
      return card(
        es
          ? many
            ? "Tienes " + a.count + " pagos vencidos"
            : "Tienes un pago vencido"
          : many
            ? "You have " + a.count + " overdue payments"
            : "You have an overdue payment",
        (es
          ? a.first.label + " venció el " + date(a.first.day) + ". "
          : a.first.label + " was due " + date(a.first.day) + ". ") +
          (es
            ? (many ? "Suman " : "Son ") +
              money(a.cents) +
              " y después te quedarían " +
              money(a.left) +
              "."
            : (many ? "They total " : "It is ") +
              money(a.cents) +
              ", leaving " +
              money(a.left) +
              "."),
        es ? "Ir a pagar" : "Go to payments",
        "/recurring",
      );
    }
    case "batch":
      return card(
        (es ? "Reserva " : "Set aside ") + money(a.batch.cents),
        date(a.batch.day) + " · " + a.batch.names,
        es ? "Ver agenda" : "View calendar",
        "/recurring",
      );
    case "credit": {
      const c = a.credit,
        when =
          c.day === today
            ? es
              ? "hoy"
              : "today"
            : c.day === shift(today, 1)
              ? es
                ? "mañana"
                : "tomorrow"
              : date(c.day);
      return card(
        es
          ? "Reserva " + money(c.cents) + " para tu cuota"
          : "Set aside " + money(c.cents) + " for your payment",
        es
          ? "El pago a " +
              c.label +
              (c.day < today
                ? " venció el "
                : c.day > shift(today, 1)
                  ? " vence el "
                  : " vence ") +
              when +
              ". Con todo lo pendiente hasta ese día, te quedarían " +
              money(a.left) +
              "."
          : c.label +
              " · " +
              when +
              ". After everything due by then, you would have " +
              money(a.left) +
              ".",
        es ? "Revisar cuota" : "Review payment",
        "/recurring",
      );
    }
    case "over":
      return card(
        es ? "Superaste tu presupuesto" : "Over budget",
        es
          ? "Tus gastos superan el plan en " + money(a.excess) + "."
          : "Spending is " + money(a.excess) + " above plan.",
        es ? "Revisar gastos" : "Review spending",
        "/plan/report",
      );
    case "limit":
      return card(
        es ? "Revisa tus gastos en gustos" : "Review discretionary spending",
        es
          ? "Llevas " +
              money(a.wants) +
              " de un límite de " +
              money(a.limit) +
              "."
          : "You’ve spent " +
              money(a.wants) +
              " against a limit of " +
              money(a.limit) +
              ".",
        es ? "Ver presupuesto" : "View budget",
        "/plan/budget",
      );
    case "save":
      return card(
        es
          ? "Faltan " + money(a.missing) + " para tu meta"
          : "You’re " + money(a.missing) + " from your goal",
        a.covered
          ? es
            ? "Completa el ahorro de esta quincena en tus bolsillos."
            : "Finish this period’s savings contribution."
          : es
            ? "Revisa tus compromisos antes de hacer otro aporte."
            : "Check your commitments before saving more.",
        es ? "Revisar ahorros" : "Review savings",
        "/plan/savings",
      );
    case "salary":
      return card(
        es ? "Organiza tu quincena" : "Plan your pay period",
        es
          ? "Ya registraste tu sueldo. Revisa la distribución del ingreso."
          : "Your salary is in. Review your allocations.",
        es ? "Ver mi plan" : "View my plan",
        "/plan",
      );
    case "classify":
      return card(
        es ? "Revisa tus movimientos" : "Review transactions",
        (es
          ? "Movimientos sin categoría en este período · "
          : "Uncategorized this period · ") + a.count,
        es ? "Clasificar" : "Categorize",
        "/transactions?category=none",
      );
    case "setup":
      return card(
        es ? "Organiza tu quincena" : "Plan your pay period",
        es
          ? "Indica cuándo recibes tu sueldo para seguir tus gastos y metas."
          : "Set your paydays to track spending and savings.",
        es ? "Configurar quincena" : "Set up pay period",
        "/plan/edit",
      );
    case "done":
      return card(
        es ? "Cumpliste tu meta de ahorro" : "Savings goal reached",
        es
          ? "Ya completaste el aporte de esta quincena."
          : "This period’s savings contribution is complete.",
        es ? "Ver avance" : "View progress",
        "/plan/savings",
      );
    case "review":
      return card(
        es ? "Revisa tu quincena" : "Review your pay period",
        es
          ? "Compara tus gastos con lo que planeaste."
          : "Compare actual spending with your plan.",
        es ? "Ver informe" : "View report",
        "/plan/report",
      );
  }
}
