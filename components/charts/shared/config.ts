// The chart's own layout and colours live in lib/chart; these are the editor's.

export const FONT_NAME = "xkcd";
export const FONT_FAMILY = `${FONT_NAME}, cursive`;
/** The xkcd font's average character width, for estimates before measuring */
export const CHAR_WIDTH = 0.55;

/** Marks chart elements that are interactive-only and left out of exports */
export const EXPORT_EXCLUDE_ATTR = "data-export-exclude";
