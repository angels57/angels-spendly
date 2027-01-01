---
name: Angel’s Spendly
description: La billetera a mano. Una tarjeta violeta con la cifra que importa, sobre papel claro y tranquilo.
colors:
  primary: "#5943cf"
  primary-foreground: "#ffffff"
  primary-dark: "#b6a9ff"
  primary-foreground-dark: "#14112e"
  hero-from: "#503acd"
  hero-to: "#6347d6"
  hero-muted: "#f1efff"
  hero-outflow: "#ffc3c3"
  background: "oklch(1 0 0)"
  background-dark: "#151324"
  foreground: "#201d35"
  foreground-dark: "oklch(0.985 0 0)"
  card-dark: "#201d35"
  muted: "#f5f4fa"
  muted-dark: "#2c2843"
  muted-foreground: "#69657d"
  muted-foreground-dark: "#bebad0"
  border: "#eae8f1"
  input: "#8e88a8"
  input-dark: "#77719a"
  track: "#dcd7ee"
  track-dark: "#443e66"
  pending: "#a85a00"
  pending-dark: "#ffb86b"
  info: "#2a6fb0"
  info-dark: "#86c0f2"
  destructive: "oklch(0.577 0.245 27.325)"
  destructive-dark: "oklch(0.704 0.191 22.216)"
  income: "#107a64"
  income-dark: "#74e4bd"
typography:
  display:
    fontFamily: "Nunito, sans-serif"
    fontSize: "clamp(1.9rem, 10vw, 2.55rem)"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Nunito, sans-serif"
    fontSize: "1.55rem"
    fontWeight: 900
    lineHeight: 1.3
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Nunito, sans-serif"
    fontSize: "1.18rem"
    fontWeight: 850
    lineHeight: 1.22
    letterSpacing: "-0.018em"
  body:
    fontFamily: "Nunito, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Nunito, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.43
  label:
    fontFamily: "Nunito, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    letterSpacing: "0.025em"
rounded:
  md: "11.2px"
  lg: "14px"
  xl: "19.6px"
  card: "21px"
  hero: "23px"
  hero-wide: "28px"
  2xl: "25.2px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.lg}"
    height: "44px"
  button-outline:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.lg}"
    height: "44px"
  button-outline-hover:
    backgroundColor: "{colors.muted}"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "4px 10px"
    height: "44px"
  quick-add:
    backgroundColor: "{colors.background}"
    rounded: "{rounded.card}"
    padding: "7px 8px"
  hero-card:
    backgroundColor: "{colors.hero-from}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.hero}"
    padding: "20px"
  plan-card:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.card}"
    padding: "15px 17px"
  segmented-control:
    backgroundColor: "{colors.muted}"
    rounded: "{rounded.xl}"
    padding: "4px"
  nav-item:
    textColor: "{colors.muted-foreground}"
    rounded: "12px"
    height: "52px"
  nav-item-active:
    textColor: "{colors.primary}"
---

# Design System: Angel’s Spendly

## Overview

**Creative North Star: "La billetera a mano"**

Abrir Spendly debe sentirse como sacar la billetera: una tarjeta violeta con la cifra que importa y, alrededor, papel claro y tranquilo. La respuesta se ve antes de leer nada más. Lo demás son filas, separadores finos y espacio.

El tono es cercano y rápido. Lo ponen la letra redondeada, los emojis de categoría y las esquinas amplias. La seriedad la ponen las cifras: grandes, alineadas y siempre con signo o etiqueta.

El diseño rechaza cuatro cosas: parecer un banco, acumular tarjetas, repetir bloques violetas y añadir adornos o juegos.

**Key Characteristics:**

- Una sola superficie violeta protagonista por pantalla.
- Nunito en toda la interfaz, con pesos altos (700 a 900) para cifras y títulos.
- Superficies planas, separadas con líneas finas y tintes suaves de violeta.
- Esquinas redondeadas en todo, desde el botón hasta la tarjeta principal.
- Emojis sobre pasteles para las categorías; iconos de línea para la interfaz.
- Tema claro y oscuro con la misma jerarquía.

## Colors

Un violeta decidido sobre neutros con un leve fondo violeta. Los tokens sin sufijo son del tema claro y los terminados en `-dark`, del oscuro.

### Primary

- **Violeta Spendly** (`primary`): botones principales, enlaces, pestaña activa, barras de progreso y foco. En oscuro se aclara (`primary-dark`) y el texto encima pasa a ser oscuro.
- **Violeta de la tarjeta** (`hero-from` a `hero-to`, degradado a 115°): solo la superficie protagonista. Es igual en los dos temas. Encima, texto blanco, textos menores en `hero-muted` y salidas de dinero en `hero-outflow`.
- **Tinte violeta** (`primary` mezclado al 8–12 % con el fondo): sugerencias, fondos de icono y navegación activa en pantallas anchas.

### Neutral

- **Papel** (`background`, `background-dark`): fondo de la página y de los controles. En oscuro, las tarjetas suben a `card-dark`.
- **Tinta** (`foreground`, `foreground-dark`): texto principal, títulos e importes.
- **Tinta suave** (`muted-foreground`, `muted-foreground-dark`): fechas, ayudas y navegación inactiva.
- **Bruma** (`muted`, `muted-dark`): fondo de controles segmentados y filas al pasar el cursor.
- **Pista** (`track`, `track-dark`): parte vacía de las barras de progreso.
- **Línea** (`border`) y **contorno de campo** (`input`): la línea separa filas y tarjetas; el contorno se distingue del fondo en al menos 3:1, para que un campo se vea antes de tocarlo.

### Estados

- **Verde ingreso** (`income`, `income-dark`): ingresos y pagos completados, siempre con signo o etiqueta.
- **Naranja pendiente** (`pending`, `pending-dark`): puntos del calendario con pagos por hacer, siempre con su leyenda, y barras a partir del 85 % de un límite, siempre con el texto «Cerca del límite».
- **Azul** (`info`, `info-dark`): icono de las cuotas en Tareas.
- **Rojo exceso** (`destructive`, `destructive-dark`): excesos de presupuesto, errores y borrado.

### Categorías

Diez pasteles fijos en `src/lib/schemas.ts`. Van solo detrás del emoji, con texto oscuro en ambos temas. No se usan para estados ni para la interfaz.

### Named Rules

**The One Violet Card Rule.** Cada pantalla tiene como mucho una superficie violeta protagonista. Si aparecen dos, una sobra.

**The Red Means Trouble Rule.** El rojo indica un exceso, un error o un borrado. Un gasto normal va en Tinta y con signo menos.

**The Never Color Alone Rule.** Un color de estado siempre va con signo, etiqueta o icono.

## Typography

**Display Font:** Nunito (con sans-serif)
**Body Font:** Nunito (con sans-serif)

**Character:** Una sola familia redondeada. La jerarquía sale del peso y del tamaño, no de mezclar letras.

### Hierarchy

- **Display** (900, `display`): el importe principal de la tarjeta violeta. Desde 701 px crece hasta `clamp(2.25rem, 4.2vw, 4rem)`.
- **Headline** (900, `headline`): título de pantalla, como «Mi plan». Con botón de volver baja a unos 21 px en móvil.
- **Title** (850 a 900, `title`): títulos de tarjeta y de sugerencia.
- **Body** (400 a 600, `body`): texto y campos. Los campos no bajan de 16 px, para que iOS no amplíe la página.
- **Body small** (600 a 700, `body-sm`): botones, filas secundarias y ayudas.
- **Label** (700, `label`): navegación inferior y encabezados de grupo («HOY», «PREFERENCIAS»). Solo esos encabezados van en mayúsculas.

### Named Rules

**The Tabular Figures Rule.** Las cifras usan ancho fijo (`tabular-nums`) en toda la app, para comparar importes en columna.

**The Whole Amount Rule.** Un importe se lee completo y en una línea. Si no cabe, se reduce la letra o cambia el diseño; nunca se corta.

## Layout

La app es una sola estructura con área desplazable. El registro rápido y la navegación quedan fuera de ella, siempre visibles.

- **Hasta 700 px:** una columna con 16 px de margen, registro rápido abajo y navegación inferior de cuatro destinos. Con el teclado abierto, la navegación cede su espacio.
- **De 701 a 999 px:** barra lateral de al menos 112 px, con icono sobre texto.
- **Desde 1000 px:** barra lateral de 212 px, que se contrae a 84 px. Inicio usa dos columnas (1,25 y 1), Plan pasa a tres tarjetas y los movimientos, a tabla.
- **Ancho de lectura:** el contenido se limita a 68rem.

El ritmo es de 4 px. Lo habitual es 8 o 12 px dentro de un grupo, 16 px entre bloques en móvil y 24 o 32 px en pantallas anchas. Ninguna pantalla se desplaza en horizontal desde 320 px.

## Elevation & Depth

El sistema es plano. La profundidad sale de líneas finas, tintes de violeta y, en oscuro, tarjetas algo más claras que el fondo. La sombra es la excepción y siempre señala algo que se puede tocar.

### Shadow Vocabulary

- **Registro rápido** (`box-shadow: 0 3px 14px #4124810d`): lo separa del contenido que pasa por detrás.
- **Pieza seleccionada** (`box-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)`): la opción activa de un control segmentado y el mando de un interruptor.
- **Velo** (negro al 10 % en diálogos y al 25 % en paneles, con desenfoque leve): aísla la ventana abierta.

### Named Rules

**The Flat Paper Rule.** Tarjetas, filas y sugerencias no llevan sombra. Se separan con una línea o con un tinte.

## Shapes

Todo es redondeado y el radio crece con el tamaño de la pieza. Los botones y campos usan 14 px (`lg`), las tarjetas 21 px (`card`) y la tarjeta violeta 23 px (`hero`), o 28 px en pantallas anchas (`hero-wide`).

El círculo se reserva para enviar, los emojis de Inicio y los días del calendario. Los iconos de tarjeta van en un cuadro redondeado de 38 px con radio de 13 px. Los bordes miden 1 px.

La tarjeta violeta lleva líneas curvas finas en una esquina, como el grabado de un billete. Es el único adorno del sistema y no aparece en otra parte.

## Components

### Buttons

- **Character:** directos y firmes; se hunden un poco al tocarlos.
- **Shape:** esquinas redondeadas (14 px) y al menos 44 × 44 px de área táctil.
- **Primary:** fondo violeta, texto blanco en negrita. Uno por bloque.
- **Outline:** fondo de papel y borde fino, para la acción secundaria.
- **Ghost:** sin fondo hasta pasar el cursor, para iconos y acciones menores.
- **Destructive:** rojo sobre un tinte rojo al 10 %, nunca rojo sólido.
- **Hover / Focus / Active:** al pasar el cursor baja al 80 % de opacidad; el foco añade un anillo violeta de 3 px; al pulsar escala a 0,97 en 150 ms.

### Chips

- **Style:** píldora de 36 px sobre Bruma. Muestra lo que la app entendió al escribir un gasto: importe, fecha y categoría.
- **State:** la categoría usa su pastel con texto oscuro y se puede cambiar ahí mismo.

### Cards / Containers

- **Corner Style:** 21 px.
- **Background:** papel en claro y `card-dark` en oscuro.
- **Shadow Strategy:** ninguna, según The Flat Paper Rule.
- **Border:** 1 px; pasa a violeta al pasar el cursor si la tarjeta es un enlace.
- **Internal Padding:** 15 × 17 px.

### Inputs / Fields

- **Style:** borde de 1 px, fondo transparente, radio de 14 px y 44 px de alto.
- **Focus:** borde violeta y anillo de 3 px al 50 %.
- **Error / Disabled:** borde y anillo rojos con el mensaje junto al campo; deshabilitado al 50 % de opacidad.

### Navigation

- **Móvil:** cuatro destinos abajo, con icono de 22 px y etiqueta de 12 px. El activo pasa a violeta, peso 900 y trazo más grueso, sin fondo.
- **Pantallas anchas:** barra lateral con un tinte violeta del 3 %. El activo lleva fondo violeta al 11 %. Ajustes queda al final.

### Tarjeta violeta

Es la firma de Spendly. Muestra el concepto y sus fechas, una cifra grande, una frase que la explica y, tras una línea fina, un dato secundario. Incluye el botón para ocultar importes. En Inicio la cifra grande es el gasto del mes, con flechas para cambiar de mes y las tres categorías mayores con su barra (blanco sobre blanco al 22 %). El dato secundario es lo que queda hasta cobrar: abre una sola resta y, desde ella, el único simulador.

### Registro rápido

Un campo dentro de una cápsula de 21 px con un botón circular violeta. Queda siempre al alcance del pulgar. Al escribir crece hacia arriba para mostrar lo que entendió, y el error permanece junto al borrador.

### Fila de movimiento

Emoji sobre su pastel (40 px), nombre y categoría a la izquierda, importe con signo a la derecha. Al deslizarla aparecen las acciones. Una fila nueva se abre en 280 ms y una pendiente se ve al 70 % de opacidad.

### Fila de categoría

Emoji sobre su pastel, nombre e importe en la misma línea. Si hay límite, debajo van la barra y lo que queda o el exceso. Tocar la fila abre sus movimientos; «Límite» es un botón aparte. En la tarjeta violeta, un exceso se marca con icono y texto en `hero-outflow`.

### Selector de vista

Dos enlaces de 44 px sobre Bruma; el activo lleva fondo Papel y sombra suave. Cambia cómo se ve el mismo mes, nunca el mes.

### Sugerencia

Tinte violeta al 8 %, sin borde ni sombra. Lleva una etiqueta corta, una conclusión, una frase y una sola acción, siempre debajo del texto en el móvil. Hay una por pantalla. En Inicio es un aviso compacto sobre la tarjeta violeta, con icono y sin etiqueta, y solo aparece si hay algo urgente.

### Motion

El movimiento explica un cambio; no decora. Nunca retrasa un dato ni cuenta una cifra desde cero: los importes aparecen siempre con su valor real.

- **La tarjeta viaja:** la tarjeta violeta es el mismo objeto en toda la app. Al cambiar de página pasa de un sitio a otro en 360 ms (`VioletCard`). Es el único momento protagonista.
- **Dirección:** entrar un nivel o avanzar en el tiempo llega desde la derecha; volver, desde la izquierda. Los enlaces lo indican con `GO` o `BACK`. La barra de navegación solo funde. Entrada de 240 ms y salida de 100 ms, con 28 px de recorrido.
- **Barras:** se llenan hasta su valor en 600 ms y se mueven si el valor cambia (`bar-fill`).
- **Estado:** los desplegables se abren en 220 ms, una fila pagada sale y las demás ocupan su sitio, y una tarea completa marca su icono.
- **Curva:** `--ease-arrive` para todo lo que llega. Sin rebotes ni bucles; solo giran los indicadores de carga.
- **Movimiento reducido:** sin desplazamientos; las páginas se funden en 120 ms y las barras aparecen llenas.

## Do's and Don'ts

### Do:

- **Do** poner la respuesta en la tarjeta violeta y el desglose debajo.
- **Do** separar los elementos de una lista con líneas finas en lugar de tarjetas.
- **Do** escribir cada importe con signo o con una etiqueta que diga qué es.
- **Do** mantener 44 × 44 px de área táctil y campos de 16 px.
- **Do** comprobar cada cambio en claro y oscuro, en los dos idiomas y desde 320 px.
- **Do** usar los tokens de `src/app/globals.css` antes que un color nuevo.

### Don't:

- **Don't** parecer un banco: nada de azul corporativo, tablas densas ni tono frío.
- **Don't** poner tarjetas dentro de tarjetas ni repetir sombras.
- **Don't** usar más de una superficie violeta protagonista por pantalla.
- **Don't** añadir medallas, confeti, mascotas ni gráficos decorativos sin escala.
- **Don't** pintar de rojo un gasto normal.
- **Don't** crear variantes del degradado violeta: siempre `--hero`, o `bg-hero` en los componentes.
