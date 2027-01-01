type Copy = {
  view: string;
  list: string;
  byCategory: string;
  setup: string;
  limit: string;
  limitOf: (name: string) => string;
  limitHint: string;
  near: string;
  over: string;
  empty: string;
  pastLimits: string;
  planGroup: string;
  planGroupHint: string;
  outside: string;
};

export const spending: Record<"es" | "en", Copy> = {
  es: {
    view: "Ver movimientos",
    list: "Lista",
    byCategory: "Por categoría",
    setup: "Editar categorías",
    limit: "Límite",
    limitOf: (name) => `Límite mensual de ${name}`,
    limitHint: "Es para todo el mes. Déjalo vacío para quitarlo.",
    near: "Cerca del límite",
    over: "Sobre el límite",
    empty: "No hay gastos ni límites este mes.",
    pastLimits: "Los límites son los que tienes hoy.",
    planGroup: "Grupo del plan",
    planGroupHint:
      "Decide en qué parte de tu quincena cuenta. También cambia los informes anteriores.",
    outside: "Elegir el grupo de cada categoría",
  },
  en: {
    view: "View transactions",
    list: "List",
    byCategory: "By category",
    setup: "Edit categories",
    limit: "Limit",
    limitOf: (name) => `Monthly limit for ${name}`,
    limitHint: "It covers the whole month. Leave it empty to remove it.",
    near: "Near the limit",
    over: "Over the limit",
    empty: "No spending or limits this month.",
    pastLimits: "Limits shown are the ones you have today.",
    planGroup: "Plan group",
    planGroupHint:
      "Sets where it counts in your pay period. It also changes earlier reports.",
    outside: "Choose each category’s group",
  },
};
