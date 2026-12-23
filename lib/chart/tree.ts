/**
 * The renderer's output: a plain tree of SVG elements, with no DOM. The app
 * turns it into DOM nodes (components/charts/shared/svg.ts); toMarkup turns
 * it into a string for Node, the blog, and tests.
 */
export interface SvgElement {
  tag: string;
  /** Written in insertion order */
  attrs: Record<string, string | number>;
  /** Strings are text content */
  children: (SvgElement | string)[];
}

export function el(
  tag: string,
  attrs: Record<string, string | number> = {},
  children: (SvgElement | string)[] = []
): SvgElement {
  return { tag, attrs, children };
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// XML 1.0 can't carry these: most control characters, U+FFFE/U+FFFF, and
// lone surrogates. They're dropped (a lone surrogate becomes U+FFFD).
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const SURROGATE = /[\uD800-\uDFFF]/g;
const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;
/**
 * A surrogate half without its partner becomes U+FFFD. It looks at the
 * neighbouring character itself, not with a lookbehind: Safari before 16.4
 * can't parse one, and then this whole file doesn't load there.
 */
const mendSurrogate = (half: string, at: number, text: string) =>
  (
    isHigh(half.charCodeAt(0))
      ? isLow(text.charCodeAt(at + 1))
      : isHigh(text.charCodeAt(at - 1))
  )
    ? half
    : "\uFFFD";

export function escapeXml(text: string): string {
  return text
    .replace(NOT_XML, "")
    .replace(SURROGATE, mendSurrogate)
    .replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** A number with at most `precision` decimals, trailing zeros dropped. */
export function formatNumber(value: number, precision?: number): string {
  if (precision === undefined) return String(value);
  const rounded = Number(value.toFixed(precision));
  // Avoid "-0"
  return String(rounded === 0 ? 0 : rounded);
}

/** Serializes elements to SVG markup; every attribute and text is escaped. */
export function toMarkup(
  nodes: (SvgElement | string)[],
  precision?: number
): string {
  return nodes
    .map((node) => {
      if (typeof node === "string") return escapeXml(node);
      const attrs = Object.entries(node.attrs)
        .map(
          ([key, value]) =>
            ` ${key}="${escapeXml(
              typeof value === "number" ? formatNumber(value, precision) : value
            )}"`
        )
        .join("");
      return node.children.length
        ? `<${node.tag}${attrs}>${toMarkup(node.children, precision)}</${node.tag}>`
        : `<${node.tag}${attrs}/>`;
    })
    .join("");
}
