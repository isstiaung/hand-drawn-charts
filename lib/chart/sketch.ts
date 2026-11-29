import rough from "roughjs";
import type { Drawable, OpSet, Options } from "roughjs/bin/core";
import type { Point } from "roughjs/bin/geometry";
import { resolveInk, type Ink, type Palette } from "./paint";
import { el, type SvgElement } from "./tree";

/** Mixes the chart seed with a shape's key into a positive 31-bit seed. */
export function shapeSeed(base: number, key: string): number {
  let h = base | 0;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(h ^ key.charCodeAt(i), 0x9e3779b1);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 1 || 1;
}

/** mulberry32 */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * roughjs's "dots" fill calls Math.random directly, ignoring the seed, so a
 * seeded generator stands in for the duration of a (synchronous) draw.
 */
export function withSeededRandom<T>(seed: number, draw: () => T): T {
  const random = Math.random;
  Math.random = seededRandom(seed);
  try {
    return draw();
  } finally {
    Math.random = random;
  }
}

/** roughjs options with colours named as inks, resolved per palette. */
export type ShapeOptions = Omit<Options, "stroke" | "fill"> & {
  stroke?: Ink;
  fill?: Ink;
};

/**
 * roughjs drawing where every shape gets its own stable seed, derived from the
 * chart seed and a key naming the shape. Distinct seeds make each bar wobble
 * differently; keying by identity rather than draw order keeps a shape's
 * strokes unchanged when other shapes appear or disappear.
 *
 * Shapes come back as SvgElement trees, built the way roughjs's own SVG
 * renderer builds them, so no DOM is needed.
 */
export class Sketch {
  private readonly generator = rough.generator();

  constructor(
    private readonly seed: number,
    private readonly palette: Palette,
    /** Decimals in path data; undefined keeps roughjs's full precision */
    private readonly precision?: number
  ) {}

  /** A seeded random stream for a shape's own wobble, stable per key */
  random(key: string): () => number {
    return seededRandom(shapeSeed(this.seed, key));
  }

  private draw(
    key: string,
    { stroke = "ink", fill, ...options }: ShapeOptions,
    make: (options: Options) => Drawable
  ): SvgElement {
    const seed = shapeSeed(this.seed, key);
    // An ink the palette leaves unpainted is no fill at all, so roughjs
    // doesn't draw one
    const filled = fill && resolveInk(this.palette, fill, "fill") ? fill : null;
    const drawable = withSeededRandom(seed, () =>
      make({ ...options, stroke, ...(filled ? { fill: filled } : {}), seed })
    );
    return el(
      "g",
      {},
      drawable.sets.map((set) => this.path(set, drawable))
    );
  }

  // Mirrors roughjs's RoughSVG.draw, attribute for attribute
  private path(set: OpSet, { options: o }: Drawable): SvgElement {
    const d = this.generator.opsToPath(set, this.precision);
    const paint = (ink: string, property: "stroke" | "fill") =>
      resolveInk(this.palette, ink as Ink, property) ?? { [property]: "none" };
    switch (set.type) {
      case "fillPath":
        return el("path", {
          d,
          stroke: "none",
          "stroke-width": "0",
          ...paint(o.fill ?? "", "fill"),
        });
      case "fillSketch":
        return el("path", {
          d,
          ...paint(o.fill ?? "", "stroke"),
          "stroke-width": `${o.fillWeight < 0 ? o.strokeWidth / 2 : o.fillWeight}`,
          fill: "none",
        });
      default:
        return el("path", {
          d,
          ...paint(o.stroke, "stroke"),
          "stroke-width": `${o.strokeWidth}`,
          fill: "none",
          // Only dashed lines carry it, so solid ones read as they always did
          ...(o.strokeLineDash?.length
            ? { "stroke-dasharray": o.strokeLineDash.join(" ") }
            : {}),
        });
    }
  }

  line(
    key: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    options: ShapeOptions
  ) {
    return this.draw(key, options, (o) =>
      this.generator.line(x1, y1, x2, y2, o)
    );
  }

  rectangle(
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    options: ShapeOptions
  ) {
    return this.draw(key, options, (o) =>
      this.generator.rectangle(x, y, width, height, o)
    );
  }

  circle(
    key: string,
    x: number,
    y: number,
    diameter: number,
    options: ShapeOptions
  ) {
    return this.draw(key, options, (o) =>
      this.generator.circle(x, y, diameter, o)
    );
  }

  polygon(key: string, points: Point[], options: ShapeOptions) {
    return this.draw(key, options, (o) => this.generator.polygon(points, o));
  }

  curve(key: string, points: Point[], options: ShapeOptions) {
    return this.draw(key, options, (o) => this.generator.curve(points, o));
  }

  linearPath(key: string, points: Point[], options: ShapeOptions) {
    return this.draw(key, options, (o) => this.generator.linearPath(points, o));
  }
}
