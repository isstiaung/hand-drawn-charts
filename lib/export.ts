import { EXPORT_EXCLUDE_ATTR } from "@/components/charts/shared/config";
import { drawChart } from "@/components/charts/shared/draw";
import { svgNode, toDom } from "@/components/charts/shared/svg";
import { bytesToBase64 } from "./base64";
import { CHART_FONT_INFO, fontStack } from "./fonts";
import { slugify } from "./slug";
import type { ChartFont, ChartSnapshot } from "./types";

/** "clipboard" copies a PNG instead of saving a file */
export type ExportFormat = "png" | "svg" | "jpeg" | "clipboard";

/**
 * Sizes to export at, in the chart's own units; PNG and JPEG come out at
 * twice as many pixels. Text stays the size it is in the editor, so a
 * preset lays the chart out afresh rather than stretching it.
 */
export const EXPORT_SIZES = {
  shown: { label: "As shown", size: null },
  wide: { label: "Widescreen, 1600 × 900", size: [800, 450] },
  social: { label: "Link preview, 1200 × 630", size: [600, 315] },
  square: { label: "Square, 1080 × 1080", size: [540, 540] },
  portrait: { label: "Portrait, 1080 × 1350", size: [540, 675] },
} as const satisfies Record<
  string,
  { label: string; size: readonly [number, number] | null }
>;
export type ExportSize = keyof typeof EXPORT_SIZES;

export interface ExportOptions {
  size: ExportSize;
  /** No paper behind the chart (JPEG can't: it's always on white) */
  transparent: boolean;
}

/** An export that failed for a reason worth telling the person */
export class ExportError extends Error {}

const SVG_NS = "http://www.w3.org/2000/svg";
const RASTER_SCALE = 2;

const fontDataUrls = new Map<ChartFont, Promise<string>>();

/** The chart's font as a data URI so exported files render correctly anywhere. */
async function getFontDataUrl(font: ChartFont): Promise<string> {
  let promise = fontDataUrls.get(font);
  if (!promise) {
    promise = (async () => {
      const res = await fetch(CHART_FONT_INFO[font].file);
      if (!res.ok) throw new Error("Failed to load chart font");
      const bytes = new Uint8Array(await res.arrayBuffer());
      return `data:font/woff2;base64,${bytesToBase64(bytes)}`;
    })();
    fontDataUrls.set(font, promise);
  }

  try {
    return await promise;
  } catch (err) {
    fontDataUrls.delete(font);
    throw err;
  }
}

interface SvgMarkup {
  markup: string;
  width: number;
  height: number;
}

/** The chart as it's on screen, without its hover and focus targets */
function shownChart(): SVGSVGElement {
  const source = document.querySelector<SVGSVGElement>("#chart-container svg");
  if (!source) throw new Error("Chart not found");
  const { value: width } = source.width.baseVal;
  const { value: height } = source.height.baseVal;
  const clone = source.cloneNode(true) as SVGSVGElement;
  clone
    .querySelectorAll(`[${EXPORT_EXCLUDE_ATTR}]`)
    .forEach((el) => el.remove());
  const svg = svgNode("svg", { width, height });
  svg.append(...clone.childNodes);
  return svg;
}

/** The chart drawn afresh to fill exactly `width` by `height`, legend and all */
function chartAt(
  chart: ChartSnapshot,
  width: number,
  height: number
): SVGSVGElement {
  const svg = svgNode("svg", { width, height });
  // Text is only measured in the document
  svg.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
  document.body.append(svg);
  try {
    // The legend goes below the height it's given, by as much at any height
    const legend = drawChart(svg, chart, width, height).height - height;
    const { nodes } = drawChart(svg, chart, width, height - legend);
    svg.append(...nodes.map(toDom));
  } catch (err) {
    if (!(err instanceof RangeError)) throw err;
    throw new ExportError(
      "The chart doesn't fit that size. Try another, or As shown."
    );
  } finally {
    svg.remove();
  }
  svg.removeAttribute("style");
  return svg;
}

/**
 * The chart as a self-contained SVG document: its font embedded, explicit
 * dimensions, and white paper behind it unless it's to be transparent.
 */
async function buildSvgMarkup(
  chart: ChartSnapshot,
  { size, transparent }: ExportOptions
): Promise<SvgMarkup> {
  const { font } = chart;
  const preset = EXPORT_SIZES[size].size;
  if (preset) {
    // Measured below, so it has to have arrived
    await document.fonts.load(`14px ${fontStack(font)}`);
  }
  const clone = preset ? chartAt(chart, preset[0], preset[1]) : shownChart();
  const width = clone.width.baseVal.value;
  const height = clone.height.baseVal.value;
  clone.setAttribute("xmlns", SVG_NS);
  clone.setAttribute("viewBox", `0 0 ${width} ${height}`);

  if (transparent) {
    // The legend's own patch of paper goes too
    clone.querySelectorAll('path[fill="white"]').forEach((el) => el.remove());
  } else {
    clone.prepend(svgNode("rect", { width, height, fill: "white" }));
  }

  // The embedded font travels with its credit and licence
  clone.insertBefore(
    document.createComment(` ${CHART_FONT_INFO[font].credit} `),
    clone.firstChild
  );

  const style = document.createElementNS(SVG_NS, "style");
  const fontUrl = await getFontDataUrl(font);
  const { family } = CHART_FONT_INFO[font];
  style.textContent = `@font-face{font-family:"${family}";src:url("${fontUrl}") format("woff2");}text{font-family:"${family}","Comic Sans MS",cursive;}`;
  clone.insertBefore(style, clone.firstChild);

  return {
    markup: new XMLSerializer().serializeToString(clone),
    width,
    height,
  };
}

export function downloadFile(href: string, filename: string) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = href;
  link.click();
}

async function rasterize(
  { markup, width, height }: SvgMarkup,
  mimeType: "image/png" | "image/jpeg"
): Promise<Blob> {
  const svgUrl = URL.createObjectURL(
    new Blob([markup], { type: "image/svg+xml;charset=utf-8" })
  );
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to render chart image"));
      img.src = svgUrl;
    });
    // Ensure the embedded font is decoded before drawing (Safari)
    try {
      await img.decode();
    } catch {
      // decode can reject even when the image is usable; drawImage below will tell
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * RASTER_SCALE);
    canvas.height = Math.round(height * RASTER_SCALE);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas not supported");

    if (mimeType === "image/jpeg") {
      // It has no transparency: what's left clear would come out black
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Failed to render chart image")),
        mimeType,
        0.95
      )
    );
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

const NO_IMAGE_COPY =
  "This browser won't copy images from here. Export a PNG instead.";

async function copyImage(png: Promise<Blob>): Promise<void> {
  // Handled below, or by the clipboard; never an unhandled rejection
  png.catch(() => {});
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    throw new ExportError(NO_IMAGE_COPY);
  }
  try {
    // Given the promise, not its result: Safari only allows a copy that
    // starts with the click, before the image is ready
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
  } catch {
    // Drawing it may be what failed: say that, if so
    await png;
    throw new ExportError(NO_IMAGE_COPY);
  }
}

export async function exportChart(
  format: ExportFormat,
  chart: ChartSnapshot,
  options: ExportOptions
): Promise<void> {
  const svg = buildSvgMarkup(chart, options);
  if (format === "clipboard") {
    return copyImage(svg.then((markup) => rasterize(markup, "image/png")));
  }
  const blob =
    format === "svg"
      ? new Blob([(await svg).markup], { type: "image/svg+xml;charset=utf-8" })
      : await rasterize(await svg, `image/${format}`);
  const url = URL.createObjectURL(blob);
  downloadFile(url, `${slugify(chart.title) || "chart"}.${format}`);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
