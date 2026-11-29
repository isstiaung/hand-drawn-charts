import type { Palette } from "./paint";
import { el, type SvgElement } from "./tree";

export type TextRole =
  | "tick"
  | "category"
  | "axisTitle"
  | "title"
  | "legend"
  /** Notes on the plot, like a target's label */
  | "annotation";

export type FontSizes = Record<TextRole, number>;

/** The editor's sizes; layout spacing scales from these. */
export const APP_FONT_SIZES: FontSizes = {
  tick: 14,
  category: 14,
  axisTitle: 16,
  title: 20,
  legend: 13,
  annotation: 13,
};

const ROLE_CLASSES: Record<TextRole, string> = {
  tick: "fig-axis",
  category: "sk-cat",
  axisTitle: "sk-axis-title",
  title: "sk-title",
  legend: "sk-key",
  annotation: "sk-annot",
};

const FILLED: TextRole[] = ["tick", "category", "legend", "annotation"];

export type MakeText = (
  role: TextRole,
  lead: Record<string, string | number>,
  content: string,
  trail?: Record<string, string | number>
) => SvgElement;

/**
 * Text for a role: under "app" the given font and black, in the attribute
 * order the editor always used; under "classes" a role class and a size,
 * with no font or colour for the page's CSS to fight.
 */
export function textMaker(
  palette: Palette,
  sizes: FontSizes,
  fontFamily: string
): MakeText {
  return (role, lead, content, trail = {}) => {
    const style: Record<string, string | number> =
      palette === "app"
        ? {
            "font-family": fontFamily,
            "font-size": sizes[role],
            ...(FILLED.includes(role) ? { fill: "black" } : {}),
          }
        : { class: ROLE_CLASSES[role], "font-size": sizes[role] };
    return el("text", { ...lead, ...style, ...trail }, [content]);
  };
}
