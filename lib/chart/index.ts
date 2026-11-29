/**
 * Hand Drawn Charts' renderer: one chart definition in, hand-drawn SVG out.
 * The editor draws with it, and `npm run build:renderer` bundles this entry
 * (roughjs and d3 included) into lib-dist/render-chart.mjs, a single file
 * that runs in plain Node with nothing installed, for the blog to vendor.
 */
export {
  renderChart,
  renderTree,
  type RenderOptions,
  type RenderResult,
  type RenderedTree,
  type Slot,
} from "./render";
export {
  CHART_DEF_VERSION,
  readChartDef,
  type Chart,
  type ChartDef,
} from "./def";
export type { FontSizes } from "./text";
export type { Palette } from "./paint";
export { toMarkup, type SvgElement } from "./tree";
