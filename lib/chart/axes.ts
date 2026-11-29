import type { RenderContext } from "./renderers/types";
import { drawTarget } from "./target";

const MAX_LABEL_CHARS = 16;

export interface XLabelLayout {
  rotate: boolean;
  /** Extra bottom space rotated labels need so they clear the axis title */
  extraHeight: number;
}

/**
 * Decides whether x labels must rotate to avoid overlapping, and how much
 * extra vertical space the rotated labels will occupy. Shared by the layout
 * (to shrink the plot area) and drawAxes (to actually rotate).
 */
export function xLabelLayout(
  labels: string[],
  plotWidth: number,
  /** Estimated width of one character of a category label */
  charWidth: number,
  /**
   * Version 3: each label's width as written (shownLabel). Labels then lie
   * flat whenever they fit, a few pixels apart
   */
  measured?: number[],
  /** Version 4: no slack below slanted labels */
  tight = false
): XLabelLayout {
  if (measured) {
    const widest = Math.max(0, ...measured);
    const rotate = widest > plotWidth / Math.max(labels.length, 1) - 3;
    // A label slanted at -30° drops half its width below its baseline;
    // version 4 leaves just that (the bottom band already holds a line)
    const extra = tight
      ? Math.round(widest * 0.5 - charWidth * 0.6)
      : Math.round(widest * 0.5) + 12;
    return { rotate, extraHeight: rotate ? Math.max(0, extra) : 0 };
  }
  const maxChars = Math.min(
    labels.reduce((longest, l) => Math.max(longest, Array.from(l).length), 0),
    MAX_LABEL_CHARS
  );
  const estWidth = maxChars * charWidth;
  const slotWidth = plotWidth / Math.max(labels.length, 1);
  const rotate = estWidth > slotWidth - 8;
  // Labels rotate -30deg, so they drop below the anchor by ~sin(30) * width
  return { rotate, extraHeight: rotate ? Math.round(estWidth * 0.5) + 12 : 0 };
}

/** A row's label as written along the bottom: long ones cut, ending in "…" */
export function shownLabel(label: string): string {
  // By code point, so an emoji is never cut in half
  const chars = Array.from(label);
  return chars.length > MAX_LABEL_CHARS
    ? `${chars.slice(0, MAX_LABEL_CHARS - 1).join("")}…`
    : chars.join("");
}

/** Draws both axes, tick labels, grid lines, and the zero line if needed. */
export function drawAxes(ctx: RenderContext, xCenters: number[]) {
  const { sketch, out, plot, chart, yScale, yTicks, formatTick, spacing } = ctx;
  const right = plot.left + plot.width;
  const bottom = plot.top + plot.height;

  // X axis line
  out.push(
    sketch.line("x-axis", plot.left, bottom, right, bottom, {
      roughness: 0.8,
      stroke: "ink",
      strokeWidth: 1.5,
    })
  );

  // Y axis line
  out.push(
    sketch.line("y-axis", plot.left, plot.top, plot.left, bottom, {
      roughness: 0.8,
      stroke: "ink",
      strokeWidth: 1.5,
    })
  );

  // Zero line when the data dips below zero
  const [lo, hi] = yScale.domain();
  const zeroY = yScale(0);
  if (lo < 0 && hi >= 0 && Math.abs(zeroY - bottom) > 1) {
    out.push(
      sketch.line("zero-line", plot.left, zeroY, right, zeroY, {
        roughness: 0.8,
        stroke: "zero",
        strokeWidth: 1,
      })
    );
  }

  // Slanted labels sit half a step apart across their slant; closer than
  // a line of text and they'd overlap, so only every few rows gets one
  // (version 2: version 1 writes them all, as it always has)
  const step = plot.width / Math.max(xCenters.length, 1);
  const labelEvery =
    ctx.rotateXLabels && chart.version >= 2
      ? Math.max(1, Math.ceil((2 * ctx.sizes.category) / step))
      : 1;

  // X axis ticks and labels
  xCenters.forEach((x, i) => {
    const tick = sketch.line(`x-tick-${i}`, x, bottom, x, bottom + 5, {
      roughness: 0.5,
      stroke: "ink",
      strokeWidth: 1,
    });
    if (i % labelEvery !== 0) {
      out.push(tick);
      return;
    }
    const display = shownLabel(chart.rows[i].label);

    const labelY =
      bottom +
      (ctx.rotateXLabels ? spacing.categoryGapRotated : spacing.categoryGap);
    out.push(
      ctx.text(
        "category",
        {
          x,
          y: labelY,
          "text-anchor": ctx.rotateXLabels ? "end" : "middle",
        },
        display,
        ctx.rotateXLabels
          ? { transform: `rotate(-30 ${ctx.num(x)} ${ctx.num(labelY)})` }
          : {}
      ),
      tick
    );
  });

  // Y axis ticks, labels, and grid lines
  yTicks.forEach((tickVal) => {
    const y = yScale(tickVal);

    out.push(
      ctx.text(
        "tick",
        {
          x: plot.left - spacing.tickGap,
          y: y + spacing.tickDy,
          "text-anchor": "end",
        },
        formatTick(tickVal)
      )
    );

    out.push(
      sketch.line(`grid-${tickVal}`, plot.left, y, right, y, {
        roughness: 0.5,
        stroke: "grid",
        strokeWidth: 0.5,
      })
    );
  });

  // Behind the marks, like the grid
  drawTarget({
    chart,
    sketch,
    text: ctx.text,
    out,
    plot,
    valueScale: yScale,
    centers: xCenters,
    horizontal: false,
    fontSize: ctx.sizes.annotation,
    width: plot.left + plot.width + 30,
    // Version 3 writes it over the marks, clear of them (render.ts)
    label: chart.version < 3,
  });
}
