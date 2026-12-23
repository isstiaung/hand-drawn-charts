# Contributing

Pull requests are welcome: fixes, chart types and options, and features that
fit a chart editor that runs entirely in the browser.

For anything bigger than a fix, open an issue first and say what you want to
change. It saves you building something that doesn't fit.

## Getting it running

You need Node 22. [Run it locally](README.md#run-it-locally) in the README
lists every script. Then:

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # lint, types, tests, the build and the lockfile; must pass
```

## What a pull request needs

- **`npm run check` passes.** It also runs on every pull request.
- **A change to behaviour comes with a test.** The tests sit beside the code,
  as `*.test.ts`.
- **A change under `lib/chart` comes with the rebuilt bundle.** Run
  `npm run build:renderer` and commit `lib-dist/render-chart.mjs`; a test
  fails while it's stale.
- **It was tried in a browser.** Say in the pull request which one, and add a
  before and after picture if the chart or the editor looks different.
- **Comments say why, not what.**

[AGENTS.md](AGENTS.md) has the conventions in full: it's written for coding
agents, and reads just as well for people.

## Ground rules

- **Nothing leaves the browser.** No server, no accounts, no analytics, no
  network calls with someone's data. A share link carries the chart after the
  `#`, which browsers don't send anywhere.
- **Old charts keep drawing exactly as they did.** Other sites draw their
  figures with this renderer. A change that would draw an existing definition
  differently, even as a fix, goes behind a new definition version
  (`CHART_DEF_VERSION` in `lib/chart/def.ts`).
- **The renderer has no DOM, and runs in older browsers.** `lib/chart` is
  bundled into one file that other sites load, so it uses nothing a page
  would have to provide, and no syntax that stops an older Safari reading the
  file, such as regex lookbehind.
- **A flow is a state machine.** Anything that spans events, timers or async
  work is a small machine in `lib/machines`, with its transitions tested.
- **Fonts need a licence that allows bundling them.** Say which it is, and
  add it to [NOTICE](NOTICE).

## Bugs

Use the bug report form. The browser and the data that drew the chart matter
more than anything else.

## Licence

By contributing, you agree your work is released under the
[MIT licence](LICENSE), like the rest of the project.
