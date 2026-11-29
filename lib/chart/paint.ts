/**
 * How the chart is coloured.
 *
 * - "app": literal colours and a hand-drawn font, as the editor draws it.
 * - "classes": no colours or fonts at all. Every stroke and fill is
 *   currentColor with a class (sk-ink, sk-grid, sk-zero, sk-c0…sk-c3) and
 *   text carries a role class, so the host page's CSS styles it.
 *
 * Drawing code names inks, not colours; resolveInk turns an ink into
 * attributes for the palette.
 */
export type Palette = "app" | "classes";

/** "s<i>" is series i */
export type Ink = "ink" | "grid" | "zero" | "paper" | `s${number}`;

export const APP_SERIES_COLORS = [
  "#dd4528",
  "#28a3dd",
  "#f3db52",
  "#ed84b5",
  "#4ab74e",
  "#9179c0",
  "#8e6d5a",
  "#f19839",
  "#949494",
];

const CLASS_SERIES = 4;
const APP_INKS = { ink: "black", grid: "#ddd", zero: "#555", paper: "white" };

/** The "app" palette's font unless the fontFamily option names another */
export const APP_FONT_FAMILY = "Shantell Sans, cursive";

export const seriesInk = (index: number): Ink => `s${index}`;

/** How many series get distinct colours before they repeat. */
export const seriesColors = (palette: Palette): number =>
  palette === "app" ? APP_SERIES_COLORS.length : CLASS_SERIES;

/**
 * The attributes that paint `property` with `ink`, or null when the palette
 * leaves it unpainted (paper under "classes": the page shows through).
 */
export function resolveInk(
  palette: Palette,
  ink: Ink,
  property: "stroke" | "fill"
): Record<string, string> | null {
  const series = ink.startsWith("s") ? Number(ink.slice(1)) : null;
  if (palette === "app") {
    const color =
      series === null
        ? APP_INKS[ink as keyof typeof APP_INKS]
        : APP_SERIES_COLORS[series % APP_SERIES_COLORS.length];
    return { [property]: color };
  }
  if (ink === "paper") return null;
  const name = series === null ? `sk-${ink}` : `sk-c${series % CLASS_SERIES}`;
  return { class: name, [property]: "currentColor" };
}
