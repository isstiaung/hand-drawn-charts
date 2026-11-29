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
export type Ink =
  | "ink"
  | "grid"
  | "zero"
  | "paper"
  /** A target line: sk-target under "classes" */
  | "target"
  /** A note's arrow: sk-annot under "classes", like its text */
  | "annot"
  | `s${number}`;

/**
 * Series colours, in order, chosen to be told apart with colour blindness:
 * neighbours stay apart under protanopia and deuteranopia (worst ΔE 12.1,
 * OKLab ×100, target 8), and so do any two of the first three, so the usual
 * two- or three-series chart is safe for everyone. Each is at least 3:1
 * against white, so thin hatching stays visible. Series past the eighth
 * reuse them with their hatching turned (render.ts).
 */
export const APP_SERIES_COLORS = [
  "#ec4647", // red
  "#257de0", // blue
  "#09a887", // aqua
  "#ef6d2a", // orange
  "#6a4ce2", // violet
  "#c88800", // mustard
  "#de719e", // pink
  "#008a17", // green
];

const CLASS_SERIES = 4;
const APP_INKS = {
  ink: "black",
  grid: "#ddd",
  zero: "#555",
  paper: "white",
  target: "#444",
  annot: "#222",
};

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
