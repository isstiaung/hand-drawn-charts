import type { FillStyle } from "../types";
import type { Ink } from "./paint";
import type { Sketch } from "./sketch";
import type { MakeText } from "./text";
import { el, type SvgElement } from "./tree";

interface LegendOptions {
  sketch: Sketch;
  text: MakeText;
  labels: string[];
  /** Each label's swatch colour */
  inks: Ink[];
  /** Rendered width of each label, from the measurer */
  labelWidths: number[];
  /** Center X position of the legend */
  x: number;
  /** Top Y position of the legend */
  y: number;
  /** Maximum legend width before items wrap to a new row */
  maxWidth: number;
  fillStyle: FillStyle;
  roughness: number;
  hachureAngle: (series: number) => number;
  num: (value: number) => string;
}

/** Height reserved for a single-row legend below the chart */
export const LEGEND_HEIGHT = 40;

const BOX_SIZE = 12;
const ITEM_GAP = 16;
const ROW_GAP = 10;
const PADDING = 8;

/** Draws the legend, wrapping items into rows; returns it and its height. */
export function drawLegend({
  sketch,
  text,
  labels,
  inks,
  labelWidths,
  x,
  y,
  maxWidth,
  fillStyle,
  roughness,
  hachureAngle,
  num,
}: LegendOptions): { node: SvgElement | null; height: number } {
  if (labels.length === 0) return { node: null, height: 0 };

  const itemWidths = labelWidths.map((width) => BOX_SIZE + 6 + width);

  // Greedy wrap into rows
  const maxRowWidth = Math.max(maxWidth - PADDING * 2, BOX_SIZE * 4);
  const rows: number[][] = [[]];
  const rowWidths: number[] = [0];
  itemWidths.forEach((itemWidth, i) => {
    const row = rows.length - 1;
    const widthIfAdded =
      rowWidths[row] + (rows[row].length > 0 ? ITEM_GAP : 0) + itemWidth;
    if (rows[row].length > 0 && widthIfAdded > maxRowWidth) {
      rows.push([i]);
      rowWidths.push(itemWidth);
    } else {
      rows[row].push(i);
      rowWidths[row] = widthIfAdded;
    }
  });

  const bgWidth = Math.max(...rowWidths) + PADDING * 2;
  const bgHeight =
    rows.length * BOX_SIZE + (rows.length - 1) * ROW_GAP + PADDING * 2;

  const left = x - bgWidth / 2;
  const g = el("g", { transform: `translate(${num(left)}, ${num(y)})` });

  g.children.push(
    sketch.rectangle("legend", 0, 0, bgWidth, bgHeight, {
      fill: "paper",
      fillStyle: "solid",
      stroke: "ink",
      strokeWidth: 1,
      roughness: roughness * 0.5,
      fillWeight: 1,
    })
  );

  rows.forEach((rowItems, rowIdx) => {
    // Center each row within the background
    let currentX = PADDING + (bgWidth - PADDING * 2 - rowWidths[rowIdx]) / 2;
    const rowY = PADDING + rowIdx * (BOX_SIZE + ROW_GAP);

    rowItems.forEach((itemIdx) => {
      g.children.push(
        sketch.rectangle(
          `legend-swatch-${itemIdx}`,
          currentX,
          rowY,
          BOX_SIZE,
          BOX_SIZE,
          {
            fill: inks[itemIdx],
            fillStyle,
            stroke: inks[itemIdx],
            strokeWidth: 1,
            roughness: roughness * 0.5,
            hachureAngle: hachureAngle(itemIdx),
          }
        )
      );

      g.children.push(
        text(
          "legend",
          { x: currentX + BOX_SIZE + 6, y: rowY + BOX_SIZE - 1 },
          labels[itemIdx]
        )
      );

      currentX += itemWidths[itemIdx] + ITEM_GAP;
    });
  });

  return { node: g, height: bgHeight };
}
