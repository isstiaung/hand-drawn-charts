import type { ChartFont } from "./types";

/** A font the chart can be drawn in: app/globals.css declares each one. */
export interface ChartFontInfo {
  /** In the font picker */
  label: string;
  /** The CSS family name */
  family: string;
  /** Served from public/; exports embed it */
  file: string;
  /**
   * Average letter width as a share of the font size, a little generous:
   * the renderer's estimate of when x labels need to slant
   */
  charWidth: number;
  /** Who made it and its licence, written into exports that embed it */
  credit: string;
}

export const CHART_FONT_INFO: Record<ChartFont, ChartFontInfo> = {
  // SIL Open Font License: free to use anywhere, commercially included
  "shantell-sans": {
    label: "Shantell Sans",
    family: "Shantell Sans",
    file: "/fonts/shantell-sans.woff2",
    // Measured: 0.50 to 0.62 across real labels, 0.55 on average
    charWidth: 0.58,
    credit:
      "Text set in Shantell Sans, (c) 2022 The Shantell Sans Project Authors, under the SIL Open Font License 1.1: https://openfontlicense.org",
  },
  // CC BY-NC 3.0: non-commercial use only, and exports carry those terms
  xkcd: {
    label: "xkcd Script (non-commercial)",
    family: "xkcd",
    file: "/fonts/xkcd-script.woff2",
    charWidth: 0.55,
    credit:
      "Text set in xkcd Script, based on the handwriting of Randall Munroe (https://xkcd.com), from https://github.com/ipython/xkcd-font, under CC BY-NC 3.0: non-commercial use only, https://creativecommons.org/licenses/by-nc/3.0/",
  },
};

/** A font-family list for the chart font, falling back to any handwriting */
export const fontStack = (font: ChartFont) =>
  `${CHART_FONT_INFO[font].family}, cursive`;
