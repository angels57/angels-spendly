import { describe, expect, it } from "vitest";
import {
  learnCategories,
  parseAmount,
  parseExpense,
  reviewAmount,
  notSpending,
  type HistoryEntry,
  type ParserCategory,
} from "./index";

// Domingo 25 de octubre de 2026, mediodía (hora local).
const NOW = new Date(2026, 9, 25, 12, 0, 0);

const categories: ParserCategory[] = [
  {
    id: "comida",
    name: "Comida",
    keywords: ["almuerzo", "cena", "lunch", "tacos"],
  },
  { id: "super", name: "Súper", keywords: ["supermercado", "groceries"] },
  { id: "cafe", name: "Café", keywords: ["coffee", "starbucks"] },
  { id: "transporte", name: "Transporte", keywords: ["uber", "taxi"] },
  { id: "casa", name: "Casa", keywords: ["renta", "luz"] },
  { id: "ocio", name: "Ocio", keywords: ["netflix", "cine"] },
];

const parse = (text: string) => parseExpense(text, categories, NOW);

describe("parseExpense: monto", () => {
  it.each([
    ["comida 12", 1200],
    ["súper 45,50", 4550],
    ["groceries 45.50", 4550],
    ["$12 lunch", 1200],
    ["cena 30€", 3000],
    ["cena 30 euros", 3000],
    ["renta 1.234,56", 123456],
    ["rent 1,234.56", 123456],
    ["renta 1.200", 120000],
    ["café 2.5", 250],
  ])("%s → %i centavos", (text, cents) => {
    expect(parse(text).amountCents).toBe(cents);
  });

  it.each([
    ["almuerzo 25 mil", 2_500_000],
    ["almuerzo 25mil", 2_500_000],
    ["taxi 12k", 1_200_000],
    ["arriendo 1,5 millones", 150_000_000],
    ["moto 2 millones de pesos", 200_000_000],
    ["mercado 120.000", 12_000_000],
    ["gasolina 60 lucas", 6_000_000],
    ["bus 1 luca", 100_000],
    ["moto medio millón", 50_000_000],
    ["arriendo un millon", 100_000_000],
    ["mercado $120.000", 12_000_000],
  ])("pesos: %s → %i centavos", (text, cents) => {
    expect(parse(text).amountCents).toBe(cents);
  });

  it.each([
    ["comida 12", null],
    ["mercado $120.000", null],
    ["almuerzo 20 mil pesos", null],
    ["netflix 15 usd", "USD"],
    ["netflix US$15", "USD"],
    ["hotel 80 dólares", "USD"],
    ["cena 30€", "EUR"],
    ["cena 30 euros", "EUR"],
    ["taxi 9000 cop", "COP"],
    ["libro 10 libras", "GBP"],
  ])("moneda: %s → %s", (text, currency) => {
    expect(parse(text).currency).toBe(currency);
  });

  it("la moneda no queda en la nota", () => {
    expect(parse("netflix 15 usd").note).toBe("Netflix");
    expect(parse("moto 2 millones de pesos").note).toBe("Moto");
  });

  it("sin número no hay monto", () => {
    expect(parse("comida").amountCents).toBeNull();
  });

  it("prefiere el número con símbolo de moneda", () => {
    expect(parse("2 cafés $8").amountCents).toBe(800);
  });

  it("sin símbolo, elige el mayor", () => {
    expect(parse("2 cafés 8").amountCents).toBe(800);
  });

  it("no confunde el día de una fecha con el monto", () => {
    const r = parse("cena 30 el 3 de octubre");
    expect(r.amountCents).toBe(3000);
    expect(r.date).toBe("2026-10-03");
  });

  it("no confunde 'hace 2 días' con el monto", () => {
    const r = parse("taxi 9 hace 2 días");
    expect(r.amountCents).toBe(900);
    expect(r.date).toBe("2026-10-23");
  });
});

describe("parseExpense: fecha", () => {
  it.each([
    ["comida 12", "2026-10-25"],
    ["comida 12 hoy", "2026-10-25"],
    ["comida 12 ayer", "2026-10-24"],
    ["uber 15 anteayer", "2026-10-23"],
    ["cine con amigos 20.000 ante ayer", "2026-10-23"],
    ["lunch 12 yesterday", "2026-10-24"],
    ["súper 45,50 el viernes pasado", "2026-10-23"],
    ["groceries 45.50 last friday", "2026-10-23"],
    ["renta 800 15/10", "2026-10-15"],
    ["taxi 3 5 days ago", "2026-10-20"],
  ])("%s → %s", (text, date) => {
    expect(parse(text).date).toBe(date);
  });

  it("un día de la semana sin 'pasado' se interpreta en el pasado", () => {
    // 21 de octubre de 2026 es miércoles: "viernes" = 16 de octubre.
    const wednesday = new Date(2026, 9, 21, 12);
    expect(parseExpense("cine 9 viernes", categories, wednesday).date).toBe(
      "2026-10-16",
    );
  });

  it("una fecha futura sin año es del año anterior", () => {
    expect(parse("cena 40 el 3 de diciembre").date).toBe("2025-12-03");
  });
});

describe("parseExpense: categoría y nota", () => {
  it.each([
    ["comida 12 ayer", "comida"],
    ["Uber 15", "transporte"],
    ["almuerzo con Ana 18", "comida"],
    ["cafés 6", "cafe"],
    ["cafe 3", "cafe"],
    ["supermercado 80", "super"],
    ["netflix 12", "ocio"],
    ["tacos 9", "comida"],
  ])("%s → %s", (text, categoryId) => {
    expect(parse(text).categoryId).toBe(categoryId);
  });

  it("sin coincidencia devuelve null", () => {
    expect(parse("zapatos 60").categoryId).toBeNull();
  });

  it("la nota es el texto sin monto ni fecha", () => {
    expect(parse("almuerzo con Ana 18 ayer").note).toBe("Almuerzo con Ana");
    expect(parse("súper 45,50 el viernes pasado").note).toBe("Súper");
    expect(parse("cena 30€ el 3 de octubre").note).toBe("Cena");
    expect(parse("$12").note).toBe("");
  });
});

describe("parseExpense: inglés", () => {
  it.each([
    ["lunch 12k", 1_200_000],
    ["concert 2 thousand", 200_000],
    ["car 3 grand", 300_000],
    ["rent 1.5 million", 150_000_000],
    ["laptop 2 millions", 200_000_000],
    ["groceries 1,234.56", 123_456],
    ["coffee 4.50", 450],
  ])("%s → %i centavos", (text, cents) => {
    expect(parse(text).amountCents).toBe(cents);
  });

  it.each([
    ["dinner 30 dollars", "USD"],
    ["taxi 20 bucks", "USD"],
    ["book 10 pounds", "GBP"],
    ["hotel 80 euros", "EUR"],
    ["lunch 12", null],
  ])("moneda: %s → %s", (text, currency) => {
    expect(parse(text).currency).toBe(currency);
  });

  it("la moneda y el multiplicador no quedan en la nota", () => {
    expect(parse("taxi 20 bucks yesterday").note).toBe("Taxi");
    expect(parse("concert 2 thousand").note).toBe("Concert");
  });
});

describe("parseExpense: categoría aprendida del historial", () => {
  // De la más reciente a la más antigua, como las devuelve la base.
  const entries: HistoryEntry[] = [
    { note: "Tinto", categoryId: "cafe" },
    { note: "Sushi con Ana", categoryId: "comida" },
    { note: "Regalo para Ana", categoryId: "ocio" },
    { note: "Peajes", categoryId: "transporte" },
    { note: "Uber al aeropuerto", categoryId: "casa" },
    { note: "D1", categoryId: "super" },
    { note: "Tinto", categoryId: "comida" },
    { note: "Zapatos", categoryId: "borrada" },
  ];
  const history = learnCategories(entries);
  const parseWith = (text: string) =>
    parseExpense(text, categories, NOW, history).categoryId;

  it.each([
    ["tinto 3 mil", "cafe"],
    ["sushi 40 mil", "comida"],
    ["d1 25 mil", "super"],
    ["peaje 12 mil", "transporte"],
    ["peajes de la semana 30 mil", "transporte"],
  ])("%s → %s", (text, categoryId) => {
    expect(parseWith(text)).toBe(categoryId);
  });

  it("la nota idéntica respeta la corrección del usuario", () => {
    expect(parseWith("uber al aeropuerto 50 mil")).toBe("casa");
  });

  it("las palabras clave ganan a una palabra suelta del historial", () => {
    expect(parseWith("uber 15")).toBe("transporte");
  });

  it("una palabra repartida entre categorías no decide", () => {
    expect(parseWith("ana 20")).toBeNull();
  });

  it("ignora categorías que ya no existen", () => {
    expect(parseWith("zapatos 60")).toBeNull();
  });

  it("sin historial se comporta como antes", () => {
    expect(parse("tinto 3 mil").categoryId).toBeNull();
  });
});

describe("learnCategories", () => {
  it("en un empate gana la más reciente", () => {
    const history = learnCategories([
      { note: "Tinto", categoryId: "cafe" },
      { note: "Tinto", categoryId: "comida" },
    ]);
    expect(history.notes.tinto).toBe("cafe");
  });

  it("gana la categoría más usada", () => {
    const history = learnCategories([
      { note: "Tinto", categoryId: "cafe" },
      { note: "Tinto", categoryId: "comida" },
      { note: "Tinto", categoryId: "comida" },
    ]);
    expect(history.notes.tinto).toBe("comida");
  });

  it("no aprende palabras vacías, números ni notas vacías", () => {
    const history = learnCategories([
      { note: "Almuerzo de la 2", categoryId: "comida" },
      { note: "", categoryId: "ocio" },
    ]);
    expect(Object.keys(history.words).sort()).toEqual(["almuerzo"]);
    expect(Object.keys(history.notes)).toEqual(["almuerzo de la 2"]);
  });
});

it("distingue la prima del salario en el registro rápido", () => {
  const income = [
    { id: "salary", name: "Sueldo", keywords: ["salario"] },
    {
      id: "extra",
      name: "Primas y bonificaciones",
      keywords: ["prima", "bono"],
    },
  ];
  expect(parseExpense("salario prima 1580000", income, NOW).categoryId).toBe(
    "extra",
  );
  expect(parseExpense("salario 1600000", income, NOW).categoryId).toBe(
    "salary",
  );
});

describe("reglas de destinatario de la lista", () => {
  const rules = [
    {
      id: "food",
      name: "Comida",
      keywords: ["desayuno → nequi 4321", "desayuno → ana maría pérez"],
    },
  ];
  it("no interpreta la llave como importe", () => {
    expect(parseExpense("Nequi …4321 3k", rules, NOW)).toMatchObject({
      categoryId: "food",
      amountCents: 300000,
      note: "Desayuno · Nequi …4321",
    });
    expect(parseExpense("Nequi 4321", rules, NOW).amountCents).toBeNull();
  });
  it("admite mayúsculas, tildes y fechas", () => {
    expect(parseExpense("6500 ANA MARIA PEREZ ayer", rules, NOW)).toMatchObject(
      {
        categoryId: "food",
        amountCents: 650000,
        date: "2026-10-24",
        ruleLabel: "Desayuno",
      },
    );
  });
  it("evita coincidencias parciales y otras cuentas", () => {
    const history = learnCategories([
      { note: "Desayuno · Nequi 4321", categoryId: "food" },
    ]);
    for (const text of [
      "Nequi 7654 5000",
      "Nequi 43210 5000",
      "4321",
      "Ana María Perezosa 5000",
    ])
      expect(parseExpense(text, rules, NOW, history).categoryId).toBeNull();
    expect(parseExpense("Nequi 4321 5000", [], NOW).ruleLabel).toBeUndefined();
  });
});

describe("reviewAmount: importes dudosos", () => {
  const review = (text: string, currency = "COP") =>
    reviewAmount(text, categories, currency, "es");
  it("no lee un negativo como gasto", () => {
    for (const text of ["-500", "almuerzo -25000", "-$500"]) {
      expect(parse(text).amountCents).toBeNull();
      expect(review(text).negative).toBe(true);
    }
    expect(parseAmount("-25")).toBeNull();
    expect(parse("almuerzo - 25000").amountCents).toBe(2500000);
    expect(review("almuerzo - 25000").negative).toBe(false);
  });
  it("propone miles en pesos colombianos si el importe es muy bajo", () => {
    expect(review("almuerzo 25").thousands).toBe("almuerzo 25 mil");
    expect(review("25 pesos de pan ayer").thousands).toBe(
      "25 mil pesos de pan ayer",
    );
    expect(parse("25 mil pesos de pan ayer").amountCents).toBe(2500000);
    for (const text of ["almuerzo 25 mil", "bus 3200", "pan 1000", "almuerzo"])
      expect(review(text).thousands).toBeNull();
    expect(review("lunch 25", "USD").thousands).toBeNull();
    expect(review("almuerzo 25 usd").thousands).toBeNull();
    expect(reviewAmount("lunch 25", [], "COP", "en").thousands).toBe(
      "lunch 25 thousand",
    );
  });
  it("conserva el destinatario al proponer miles", () => {
    const rules = [
      { id: "food", name: "Comida", keywords: ["Desayuno → Nequi 4321"] },
    ];
    expect(reviewAmount("Nequi 4321 pan 6", rules, "COP", "es").thousands).toBe(
      "Nequi 4321 pan 6 mil",
    );
  });
  it("avisa de un segundo importe, no de una cantidad", () => {
    expect(review("café 5 mil y taxi 12 mil").multiple).toBe(true);
    expect(review("café 5000 y taxi 12000").multiple).toBe(true);
    expect(review("2 cafés 8 mil").multiple).toBe(false);
    expect(review("almuerzo 25 mil ayer").multiple).toBe(false);
  });
});

describe("cantidades y dinero que no se gasta", () => {
  const unit = (text: string) =>
    reviewAmount(text, categories, "COP", "es").unit;
  it("ofrece el total de varias unidades", () => {
    expect(unit("2 empanadas de 3500")).toEqual({
      cents: 700_000,
      text: "2 empanadas 7000",
    });
    expect(unit("3 cafés a 5 mil ayer")).toEqual({
      cents: 1_500_000,
      text: "3 cafés 15000 ayer",
    });
    // La propuesta no se vuelve a multiplicar.
    expect(unit("2 empanadas 7000")).toBeNull();
    for (const text of ["2 cafés 8 mil", "almuerzo 25 mil", "pan de 4 mil"])
      expect(unit(text)).toBeNull();
  });
  it.each([
    ["retiré 100 mil del cajero", "cash"],
    ["saqué 50 mil en efectivo", "cash"],
    ["aporté 50 mil a emergencias", "savings"],
    ["ahorré 20 mil", "savings"],
    ["almuerzo 25 mil", null],
    ["cajero 20 mil", null],
  ])("%s → %s", (text, kind) => {
    expect(notSpending(text)).toBe(kind);
  });
});
