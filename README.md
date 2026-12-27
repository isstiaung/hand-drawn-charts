<h1 align="center">Hand Drawn Charts</h1>

<p align="center">
  Sketchy, hand-drawn charts in your browser. Paste your data, tweak the
  wobble, then export it, share it, or draw it on your own site.
</p>

<p align="center"><a href="https://hdc.isstiaung.me"><strong>Open the editor →</strong></a></p>

<p align="center">
  <img src="docs/images/editor.png" width="900" alt="The editor: a grouped bar chart titled 'A side project, honestly', planned against actual hours for Idea, Tooling, Features, Bugs and README, with a tooltip on Bugs, on a sheet of paper in the middle. A toolbar along the top holds My Charts, the chart's name, undo and redo, Share link, Copy for blog and Export; chart type and style are on the left, the data table on the right.">
</p>

https://github.com/user-attachments/assets/9826d944-91a7-4baa-9332-472b969c5ad2

<p align="center">
  <sub>39 seconds, with a voice-over: a CSV of houseplants becomes a sketched bar
  chart, gets a handwritten note and is exported as a PNG.
  <a href="https://isstiaung.me/projects/hand-drawn-charts/">Transcript on the blog</a>.</sub>
</p>

## What it draws

<p align="center">
  <img src="docs/images/grouped-bar.svg" width="32%" alt="Grouped bar chart: a side project, hours planned against hours spent. Bugs took 14 hours against 2 planned; the README took half an hour.">
  <img src="docs/images/stacked-bar.svg" width="32%" alt="Stacked bar chart: where a work week's hours went, meetings, deep work and Slack, Monday to Friday.">
  <img src="docs/images/line.svg" width="32%" alt="Line chart: mood during a deploy, falling to 1 at 'fail' and climbing to 9 at 'live'.">
</p>

<p align="center">
  <img src="docs/images/donut.svg" width="32%" alt="Donut chart: a weekday's 24 hours, work 38%, sleep 31%, everything else 25%, commute 6%.">
  <img src="docs/images/waffle.svg" width="32%" alt="Waffle chart: a year of books by format, a hundred squares shared out: paper 48, Kindle 30, audio 22.">
  <img src="docs/images/timeline.svg" width="32%" alt="Timeline: a side project's stages over 22 weeks. Idea, features and launch share the top row; tooling and bugs, which overlap them, sit on a row below.">
</p>

Grouped and stacked bars (upright or on their side), lines, donuts, waffles
and timelines, with seven fills:

<p align="center">
  <img src="docs/images/fills.svg" width="720" alt="The same small bar chart in each fill style: hachure, solid, zigzag, cross-hatch, dots, dashed and zigzag-line.">
</p>

Every chart image on this page was drawn by the project's own renderer
(`npm run readme-images`), the same code the editor uses.

## Features

**Getting data in**

- Paste cells straight from Excel or Google Sheets, anywhere on the page.
- Drop or pick a CSV or TSV file. Numbers like `1,234`, `₹1,200`, `45%`,
  `1.5M` and `(1,200)` are read as you'd expect, and so are decimal commas
  (`1.234,56`). It says what it had to decide, and which cells it couldn't
  read.
- Edit any cell, row label or series name in place. Drag rows into order (or
  move them with the arrow keys), or sort them by a series, total or label.
- Start from an example: six charts in My Charts that show what it can do.

**Making it look right**

- Grouped bar, stacked bar and line charts. Bars start at zero, with negative
  values hanging below it; lines fit the axis to the data.
- Donuts and waffles for a whole's parts: each row a part, each series a
  whole of its own, side by side.
- Timelines: each row a span, given by its end (stages that follow on) or
  its start and end, in lanes by track.
- Bars can lie on their side, with long row labels written out down the left.
- A target line, flat or as a pace to keep; running totals; a log scale for
  values spanning orders of magnitude; and empty cells, which leave a gap
  while the row keeps its place.
- A unit on the axis (`%`, `$10K`, `80 books`), and where the axis starts
  and ends.
- Colours for each series, or for a single bar, slice or span, from a
  colour-blind-safe palette; or highlight one and grey out the rest.
- Hand-written notes with arrows, pointing at any bar or point, placed clear
  of the marks.
- A roughness slider, seven fills, and Re-roll sketch for a fresh wobble. Strokes
  are seeded per shape, so the chart doesn't jitter while you type.
- Big numbers abbreviate (`1.5M`), long labels slant, and the legend wraps.
- Drawn in [Shantell Sans](https://shantellsans.com), free to use anywhere,
  or xkcd Script for non-commercial charts.

**Keeping them**

- My Charts keeps every chart in your browser, each saved as you go and
  named by its title. Open, duplicate or delete them; a shared link opens
  as a new one, so the chart you had is never replaced.
- It lives only in this browser (Safari may clear a site's storage after a
  week away), so Back up all saves every chart to one backup file, and
  Restore adds a backup's charts back, here or in another browser. A dot on
  My Charts says when your charts aren't backed up.

**Getting it out**

- PNG (at 2×), JPEG, or a true vector SVG with the font embedded, named after
  the chart's title. As shown, or laid out afresh for a slide, a link
  preview, a square or a portrait post; on white, or transparent.
- Copy image, to paste straight into a message or a document.
- A share link that carries the whole chart, compressed into the link itself
  (see [below](#how-share-links-work)).
- Copy for blog: the chart as a JSON definition that a site can draw at build
  time with the [renderer](#draw-charts-in-your-own-site).

**Everyday**

- Undo and redo (Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z); a burst of typing in one field
  is one step.
- Saves to your browser as you go. If the browser blocks storage, it still
  works for the session and says so.
- Works on phones, and with a keyboard and screen reader: every row of the
  chart can be focused and read, and Esc closes the tooltip.
- Works offline once you've opened it, and can be installed like an app
  (Add to Home Screen, or Install in the browser's menu). On an iPhone or
  iPad the installed app keeps its own charts, apart from Safari's: move
  them across with Back up all and Restore.
- No backend and no account. Your data stays in your browser.

## How share links work

"Share link" turns the chart into JSON, compresses it with DEFLATE (the
browser's built-in `CompressionStream`), and writes the result in URL-safe
base64 after `#chart=`:

```
https://hdc.isstiaung.me/#chart=VY9BCsIwFETvMusgqViwOYALUTeKG-kirV8TiKkkabWU3l0SlNrtvDf8-QM6iIwh6GAIAmftdfBgeO9kRQYC-8YGBYb-FySlcVHy5DT5g3yQh7hMpGRwzStmA8y3tpUWDJ00bZKLNS9HNuENVTNc5DO8l-4fZ5zzciwZaiVdOPXPuN1oS4iX27uy5D1EtsgZbtqYY-jTe0rWqnWUptMVYrUcPw
```

Browsers never send the part after `#` to the server, so nothing is stored
anywhere: the link *is* the chart. Opening one decodes it in the browser
(refusing anything that would inflate past 5 MB) and opens it as a chart of
its own in My Charts, so the chart you had is kept; "Back to My Chart"
returns to it. A link is a snapshot, and anyone who has it can see the data.

## Draw charts in your own site

The editor draws with `lib/chart`, a renderer that needs no DOM.
`npm run build:renderer` bundles it with roughjs and d3 into one file,
[`lib-dist/render-chart.mjs`](lib-dist/render-chart.mjs), which runs in plain
Node with nothing installed. Copy that file into any project:

```js
import { renderChart } from "./render-chart.mjs";

const { width, height, body } = renderChart(
  {
    v: 7, // the newest version; leave it out and you get version 1
    chart: "line",
    title: "Mood during a deploy",
    series: ["Mood"],
    rows: [
      { label: "push", values: [6] },
      { label: "fail", values: [1] },
      { label: "live", values: [9] },
    ],
  },
  { palette: "classes", title: false, legend: false }
);

const svg = `<svg viewBox="0 0 ${width} ${height}">${body}</svg>`;
```

- **`palette`**: `"app"` draws in the editor's colours and font.
  `"classes"` uses only `currentColor` plus classes, so your CSS decides the
  look: `sk-ink`, `sk-grid`, `sk-zero`, `sk-c0`…`sk-c3`, `sk-muted`,
  `sk-target` and `sk-annot` on marks; `sk-slice` (donut and waffle parts) and `sk-band`
  (timeline spans) on groups; and `fig-axis`, `sk-cat`, `sk-axis-title`,
  `sk-title`, `sk-key` and `sk-annot` on text.
- **Other options**: `width`, `height`, `title`, `legend`, `fontFamily`
  (under `"app"`), `fontSize`, `charWidth` (for estimating text width) and
  `precision`. See
  [`lib/chart/render.ts`](lib/chart/render.ts).
- **Definitions**: the format "Copy for blog" writes, documented in
  [`lib/chart/def.ts`](lib/chart/def.ts). Each says its version (`v`), and
  every version draws exactly as it did when it shipped, so a figure never
  changes under you. Use the newest (5) for new charts: it draws lines by
  hand, keeps notes and labels clear of each other and of the marks, places
  units (`"$10K"`, `"60K INR"`, and a word unit once: `"80 books"`, or on
  every tick with `unitTicks: "all"`), and takes `min` and `max` for the
  value axis, and picks colours with `colors` (one per series) or a row's
  `color`: a place in the palette, or `"muted"`. An older renderer refuses a
  newer version rather than drawing it wrong.
- **Guarantees**: the same input always gives byte-identical output, every
  piece of text is escaped, and bad input throws an `Error` with a clear
  message.

[isstiaung.me](https://isstiaung.me) uses it to draw its `sketch` figures at
build time in the blog's own colours and fonts.

## Run it locally

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build: a fully static site in `out/`, with the service worker that keeps it for offline use |
| `npm run preview` | Build, then serve `out/` through Wrangler as Cloudflare would (open `/?offline` to try it offline) |
| `npm run deploy` | Build `main` in a clean checkout and [deploy it](#deploying) |
| `npm test` | Unit tests (Vitest) |
| `npm run check` | Everything before a release: lint, types, tests, the build, and whether npm 10 accepts the lockfile |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run build:renderer` | Rebuild `lib-dist/render-chart.mjs` after changing `lib/chart` (a test fails while it's stale) |
| `npm run readme-images` | Redraw the chart images in this README |
| `npm run generate-icons` | Regenerate the logo, favicons and social card |

### Configuration

Copy `.env.example` to `.env` if you need it. There are two variables:

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | No | Absolute base URL of the deployed site, used for the link preview image (Open Graph and Twitter cards), `sitemap.xml` and the sitemap line in `robots.txt`. Defaults to `http://localhost:3000`. |
| `NEXT_PUBLIC_OFFLINE` | No | Set to `off` to build without offline use. Browsers keep a service worker whatever is deployed later, so that build's worker removes the kept files and itself from browsers that have one. |

`NEXT_PUBLIC_*` values are inlined at build time, so set them in the build
environment, not as runtime variables.

### Deploying

`npm run build` produces a plain static site in `out/` (Next.js
`output: "export"`), with no server code. It deploys to Cloudflare Workers as
static assets; the config is in `wrangler.jsonc` (change `name` to your own
worker's):

```bash
npx wrangler login   # once
npm run deploy
```

`npm run deploy` builds `main`, as it is on GitHub, in a clean checkout and
deploys that, with `NEXT_PUBLIC_SITE_URL` from your `.env`. Nothing deploys on
its own when a pull request is merged. The config turns the Worker's
`workers.dev` address off, so attach your own domain to it in Cloudflare's
dashboard, or set `workers_dev` to `true`.

Any static host works too: run `npm run build` and upload `out/` to Netlify,
GitHub Pages, S3 and so on.

## How it's built

Next.js 15 (static export), roughjs and d3 for the drawing, Zustand (with
zundo for undo) for state, papaparse for CSV, Tailwind CSS 4 (with a small set of component classes in
`app/globals.css`),
and Vitest.

- **One renderer.** `lib/chart` turns a chart definition into a tree of SVG
  elements plus one slot per row. Each chart type adds its marks
  (`lib/chart/renderers/`), and `Sketch` gives every shape its own stable
  roughjs seed. The editor turns the tree into DOM nodes
  (`components/charts/RoughChart.tsx`) and lays focusable hover targets over
  the slots; `renderChart` turns it into markup.
- **State.** A Zustand store (`lib/store.ts`) saves to LocalStorage and keeps
  the undo history. Anything loaded from outside, a saved session or a share
  link, is validated first (`lib/snapshot.ts`).
- **Flows as state machines.** Importing, exporting, copying, opening a shared
  link, the tooltip and undo grouping are small, unit-tested state machines in
  `lib/machines/`. Each one's state is on the page as
  `data-machine`/`data-state`, so tests and agents can wait on it.
  [AGENTS.md](AGENTS.md) lists them and the conventions for contributing.
- **Offline.** A service worker (`lib/offline/`) keeps each build of the
  site whole on the device. Online, the page still comes from the network
  first, so a new release shows at once; the kept copy is for when the
  network fails or is too slow. A new build replaces the kept one as soon
  as all of it has been fetched.

## Contributing

Pull requests are welcome; [CONTRIBUTING.md](CONTRIBUTING.md) says what they
need. Found a bug? Use the bug report form under Issues; the browser and the
data that drew the chart matter most.

## License

The source code is MIT licensed; see [LICENSE](LICENSE).

The bundled fonts have their own licences:

- **Shantell Sans**, the default (`public/fonts/shantell-sans.woff2`), is under
  the [SIL Open Font License 1.1](public/fonts/OFL-shantell-sans.txt): free to
  use anywhere, commercially included.
- **xkcd Script**, which the font picker also offers
  (`public/fonts/xkcd-script.woff2`), is
  ["xkcd Script"](https://github.com/ipython/xkcd-font), licensed
  [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/) and based on
  the handwriting of [Randall Munroe](https://xkcd.com): non-commercial use
  only, with attribution.

Exports embed the font they were drawn in, so a chart drawn in xkcd Script
carries its terms. See [NOTICE](NOTICE) for details.
