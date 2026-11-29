import type { RenderContext } from "./renderers/types";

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
  charWidth: number
): XLabelLayout {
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

  // X axis ticks and labels
  xCenters.forEach((x, i) => {
    // By code point, so an emoji is never cut in half
    const chars = Array.from(chart.rows[i].label);
    const display =
      chars.length > MAX_LABEL_CHARS
        ? `${chars.slice(0, MAX_LABEL_CHARS - 1).join("")}…`
        : chars.join("");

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
      )
    );

    out.push(
      sketch.line(`x-tick-${i}`, x, bottom, x, bottom + 5, {
        roughness: 0.5,
        stroke: "ink",
        strokeWidth: 1,
      })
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
}
