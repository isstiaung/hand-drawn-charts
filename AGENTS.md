# Hand Drawn Charts: notes for agents

A fully client-side Next.js 15 app (static export, no server code) for
sketchy charts. See README.md for features and architecture.

## Commands

```bash
npm run dev        # dev server (http://localhost:3000)
npm run build      # static site in out/, with its service worker (out/sw.js)
npm run preview    # build, then serve out/ through Wrangler as Cloudflare would
npm test           # Vitest
npm run check      # lint, types, tests, build, npm 10 lockfile: run before a PR
npm run lint
npm run typecheck
npm run deploy     # the maintainer's call: see below
```

Work goes on a branch with a pull request, and the maintainer merges it.
Merging deploys nothing. GitHub refuses a direct push to `main`, the
maintainer's included, and merges a pull request only once its check has
passed.

Deploy only when the maintainer asks for that deploy, and only with
`npm run deploy`, never a bare `wrangler deploy`. It builds `main` as it is
on GitHub in a clean checkout and refuses anything else; add
`-- --build-only` to try a build without deploying. Then check the live
site. Nothing on GitHub deploys the site: a Cloudflare build connected to a
public repo posts checks that show the account's ID. The one workflow,
`.github/workflows/pull-request.yml`, runs `npm run check` on a pull request
and holds no credentials.

`npm run check` tests the lockfile with **npm 10**, which Node 22 comes with
and which is stricter about it than newer npm. Keep one version of a package
where you can (esbuild matches the version wrangler pins), because a second
copy that a newer npm leaves out of the lockfile makes `npm ci` refuse to
install.

## Versions held back on purpose

Checked in November 2026. Revisit these, but don't upgrade past them blindly:

- **Next.js stays on 15.** Next 16 adds about 30 KB of gzipped JavaScript
  (its bundled React and router grew), roughly +20%, and this static app
  uses none of its new features. Revisit when 15 nears end of support.
- **TypeScript stays on 6.0.** TypeScript 7's package no longer exposes
  the classic compiler API, which typescript-eslint (supports up to 6.0)
  and Next's build-time type check need.
- **ESLint stays on 9.** eslint-plugin-react, eslint-plugin-import and
  eslint-plugin-jsx-a11y (pulled in by eslint-config-next) don't accept
  ESLint 10 yet, so `npm ci` would refuse to install and the deploy
  would fail.

## The renderer is shared

`lib/chart` draws every chart, with no DOM, and isstiaung.me draws its
`sketch` figures with the same code, vendored as `lib-dist/render-chart.mjs`.
So:

- After changing anything under `lib/chart`, run `npm run build:renderer`
  and commit `lib-dist/render-chart.mjs` with it. `lib/chart/bundle.test.ts`
  fails while the bundle is stale.
- The public surface is `renderChart(def, opts) → { width, height, body,
  slots }` and the definition format in `lib/chart/def.ts`.
- **Versions keep old figures exact.** A definition says which version it
  is (`v`, missing means 1), and every version draws exactly as it did when
  it shipped. Version 1 is frozen; version 2 adds horizontal bars, targets,
  running totals, log scales, notes, empty cells, donuts and waffles, and two
  layout fixes; version 3 adds `unitBefore` and draws more like a hand;
  version 4 adds `min` and `max` and reads better in a post; version 5 adds
  picked colours, `colors` and a row's `color`; version 6 adds no fields and
  keeps notes and target labels off other rows' bars and other series'
  lines; version 7 adds none either, and keeps a label clear of a note's
  arrow and a note off a solid bar that fills its row (the lists are at
  `CHART_DEF_VERSION`). A definition using a field
  newer than its version is refused, so an older renderer, which would skip
  that field, is never handed it.
- So any change that would draw an existing definition differently, even as
  a fix, goes behind a new `CHART_DEF_VERSION` (pass `chart.version` to it,
  as `fittedDomain` and the slanted-label thinning do). The editor and Copy
  for Blog use the newest. The blog's side needs the new bundle: tell the
  maintainer.
- The editor must look the same unless a change means it to: the layout
  constants are formulas of the font sizes that reproduce the editor's old
  numbers exactly. The snapshots in `lib/chart/__snapshots__` cover the
  blog's palette; to check the editor, compare its chart SVG before and
  after in a browser.

## UI flows are explicit state machines

Every flow that spans events, timers or async work is a small machine in
`lib/machines/`: a discriminated-union state, an event union, and a pure
`transition(state, event)` function, unit-tested in `machines.test.ts`.
Components run them with `useReducer`. Each machine's current state is on
its element as `data-machine="<name>" data-state="<state>"`.

| Machine (`data-machine`) | States (`data-state`) | Code |
| --- | --- | --- |
| `app` | `loading`, `ready` (plus `data-storage`: `saving` or `unsaved`) | `app/page.tsx`, `lib/storage.ts` |
| `chart` (the `<svg>`) | `empty`, `draft` (drawn before the font loaded), `ready` | `components/charts/RoughChart.tsx` |
| `tooltip` (`#chart-container`) | `hidden`, `shown` (plus `data-via`: `pointer`, `touch`, `keyboard`) | `lib/machines/tooltip.ts` |
| `import` | `idle`, `reading`, `imported`, `failed` | `lib/machines/importFlow.ts` |
| `restore` (My Charts) | `idle`, `reading`, `restored`, `failed` | `lib/machines/restoreFlow.ts` |
| `export` | `idle`, `exporting`, `copied` (Copy image), `failed` | `lib/machines/exportFlow.ts` |
| `row-drag` (the data table) | `idle`, `dragging` | `lib/machines/rowDrag.ts` |
| `share` | `idle`, `preparing`, `copied`, `manual`, `failed` | `lib/machines/copyFlow.ts` |
| `blog-figure` | same as `share` | `lib/machines/copyFlow.ts` |
| `shared-link` | `opening`, `opened`, `broken` (gone when idle) | `lib/machines/sharedLink.ts` |
| text inputs (title, axis labels) | `synced`, `pending` | `components/DebouncedInput.tsx` |

Undo grouping (`lib/machines/editGroups.ts`) is a machine too, without a
DOM state: it decides which edits share an undo step.

When you add a flow, keep to the pattern:

- **States, not flags.** No `isLoading` plus `error` plus `data` side by
  side: one union, so impossible combinations can't be written.
- **Handlers dispatch events; the machine decides.** Work without a
  payload runs as the effect of entering a state (export, copy), so a
  repeated click is just an event the machine ignores. Work with a payload
  (a file, a link) carries an id, and a result for an older id is dropped,
  so the newest wins.
- **Text comes from the state.** Status messages, button labels and
  `aria-busy` are derived from it, never set on the side.
- **Expose it.** Put `data-machine` and `data-state` on the flow's root
  element, and add it to the table above.
- **Test the transition function** without a DOM.

Left implicit on purpose, because each is two states, local, and nothing
waits on it: a number cell's raw text while focused (`DataTable.tsx`), the
cached font for exports (`lib/export.ts`), chart measuring
(`useChartDimensions.ts`), the drag-over highlight, the My Charts, Export
and Sort panels (`components/Popover.tsx`, which keeps them mounted while
closed, so a restore in progress and the export's options survive), the
Options fold (a `<details>`), My Charts' ask-before-delete
(`components/ChartLibrary.tsx`), and starting the service worker
(`lib/offline/register.ts`), which shows nothing.

My Charts (`lib/library.ts`) keeps every chart in this browser. The open
chart still lives in the chart store; its entry is kept in step with it,
and switching charts clears undo, so undo never crosses charts. A shared
link opens as a new chart rather than replacing the open one (or reopens
the one the same link made before). Nothing is ever deleted for the
person: past 100 charts, New Chart and Duplicate stop until they delete
one, and a shared link still opens. The list lives only in this browser
(Safari may clear a site's storage after a week away), so Back up all
writes a backup file and Restore adds one's charts back, never replacing
any. A dot on the My Charts button reminds the person while a chart of
theirs has never been backed up, or has changed since a backup a week old
(`needsBackup`).

**One order of fields.** My Charts compares charts as JSON, so a chart's
fields have one order everywhere: `defaultSnapshot`, `pickSnapshot` and
`sanitizeSnapshot` list them alike, and rows are built with `makeRow`. The
editor also stops at `LIMITS`, where loading would cut
(`lib/editing.test.ts` checks both).

Exports at a set size (`lib/export.ts`) draw the chart again with
`drawChart`, the same call the editor makes; As shown copies what's on
screen.

## Offline

The built site opens without a network: a service worker keeps it on the
device. `lib/offline/plan.ts` holds the rules as plain, tested functions,
`lib/offline/sw.ts` is the worker, and `scripts/build-sw.mjs` bundles it into
`out/sw.js` after `next build`, with the build's file names and a hash of
their contents. `npm run dev` has no worker. A build served on this machine
(`npm run preview`) starts one only at `/?offline`: a worker outlives its
server, and would answer for whatever runs on that port next.

- **One build, kept whole.** Each build has its own cache, filled all or
  nothing when its worker installs. Don't cache answers as they pass: a cache
  holding two builds' files is how a page ends up half old.
- **Nobody waits to see a release.** The page and the files with plain names
  (fonts, icons) come from the network first, the kept copy only when the
  network fails, answers with an error, or takes over four seconds. Files
  under `/_next/static/`, whose names are hashes of their contents, come
  from the kept copy.
- **A new worker takes over at once** (`skipWaiting`), in open tabs too, and
  removes the build before it. The kept copy must not lag behind what the
  person has already used: an older build opened after a newer one reads
  charts saved by the newer one and saves them again without what it doesn't
  know (`sanitizeSnapshot` drops it). So the editor must not fetch code late
  by a hashed name (`next/dynamic`, `import()`): a page open across a
  release would ask for a file that's gone. If that's ever needed, keep the
  previous build's cache until its pages have closed.
- **A new file the editor loads** is kept without doing anything, unless it's
  in `NOT_KEPT` (`plan.ts`), the list of what only crawlers and link previews
  ask for.
- **If the kept files go missing** while the worker lives on, opening the
  page fetches them again; if the server has moved on to another build,
  nothing is kept until that build's worker installs.
- **A deployed worker can't be rolled back.** Browsers keep the last worker
  they were given, whatever is deployed afterwards: removing `sw.js` or
  deploying an older build leaves it running for everyone who has visited.
  A bad worker is fixed by releasing a better one, which takes over on the
  next visit. To withdraw offline use altogether, build with
  `NEXT_PUBLIC_OFFLINE=off` (in `.env` or the environment of
  `npm run deploy`): pages stop starting a worker, and `sw.js` becomes
  `lib/offline/retire.ts`, which deletes the kept files and removes itself
  from each browser on its next visit. Keep deploying it that way for as
  long as browsers with the old worker may come back.

To check it, serve a build (`npm run preview`), open `/?offline`, wait for
a controller and the cache, go offline, and reload: the app and chart reach
`ready`. For a release, build twice (a build's ID is random, so the two
differ), serve the second on the same port, and reload: the new page shows,
and within seconds the only cache is the new build's. Also worth a run
after changing the worker: a second tab across a release, a server that is
slow, answers 503 or drops connections, a release with one file missing
(the old build stays), and the cache deleted by hand.

## The editor's look

A sketchbook on a desk: controls lie flat on the dotted desk in sections
(`.panel`), and only the chart sits on a sheet of paper (`.paper`). Text is
the chart's ink; the one accent, `primary`, is an editor's blue pencil (the
chart's second series colour) for what's selected or focused. Buttons are
quiet outlines, and the main action, Export, is the one filled button.
Labels are in sentence case. The toolbar holds what acts on the whole chart
(My Charts, its name, undo, sharing, export); on a phone the chart comes
first, then its data, then the controls.

## Driving the app in a browser

Wait on states instead of sleeping:

```js
await page.waitForSelector('[data-machine="app"][data-state="ready"]');
await page.waitForSelector('svg[data-machine="chart"][data-state="ready"]');
await page.setInputFiles('[data-machine="import"] input[type="file"]', "data.csv");
await page.waitForSelector('[data-machine="import"][data-state="imported"]');
```

The chart font is preloaded, so `page.goto` waits for it by default. To see
the `draft` state, navigate with `waitUntil: "commit"`.

`npm run build` writes `.next/` too. Running it while `npm run dev` is up
leaves the dev page serving HTML whose scripts are gone (it never leaves
`loading`): stop the dev server, delete `.next/`, start it again.
