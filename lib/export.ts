import { EXPORT_EXCLUDE_ATTR } from "@/components/charts/shared/config";
import { bytesToBase64 } from "./base64";
import { CHART_FONT_INFO } from "./fonts";
import { slugify } from "./slug";
import type { ChartFont } from "./types";

export type ExportFormat = "png" | "svg" | "jpeg";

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

/**
 * Serializes the live chart svg into a self-contained SVG document:
 * white background, embedded font, explicit dimensions, and none of the
 * invisible hover/focus targets.
 */
async function buildSvgMarkup(font: ChartFont): Promise<SvgMarkup> {
  const source = document.querySelector<SVGSVGElement>("#chart-container svg");
  if (!source) throw new Error("Chart not found");

  const width = source.width.baseVal.value;
  const height = source.height.baseVal.value;

  const clone = source.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", SVG_NS);
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
  clone.removeAttribute("role");
  clone.removeAttribute("aria-label");
  clone
    .querySelectorAll(`[${EXPORT_EXCLUDE_ATTR}]`)
    .forEach((el) => el.remove());

  const background = document.createElementNS(SVG_NS, "rect");
  background.setAttribute("width", String(width));
  background.setAttribute("height", String(height));
  background.setAttribute("fill", "white");
  clone.insertBefore(background, clone.firstChild);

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

  return { markup: new XMLSerializer().serializeToString(clone), width, height };
}

export function downloadFile(href: string, filename: string) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = href;
  link.click();
}

async function rasterize(
  { markup, width, height }: SvgMarkup,
  mimeType: string,
  quality?: number
): Promise<string> {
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

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(mimeType, quality);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export async function exportChart(
  format: ExportFormat,
  title: string,
  font: ChartFont
): Promise<void> {
  const filename = slugify(title) || "chart";
  const svg = await buildSvgMarkup(font);

  if (format === "svg") {
    const url = URL.createObjectURL(
      new Blob([svg.markup], { type: "image/svg+xml;charset=utf-8" })
    );
    downloadFile(url, `${filename}.svg`);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }

  const dataUrl =
    format === "png"
      ? await rasterize(svg, "image/png")
      : await rasterize(svg, "image/jpeg", 0.95);
  downloadFile(dataUrl, `${filename}.${format}`);
}
