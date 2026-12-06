# Bug Hunt Bench — how the site is built

*Moved here from the repo root on 2026-09-05; the root README is now the public front page (leaderboard, FAQ). This file is the design and maintenance notes for the site itself.*

The public site for **Bug Hunt Bench**: 105 real bugs planted in two production
codebases, frontier coding models given one round per repo, and every diff
graded blind against a withheld answer key.

Static HTML, CSS and vanilla ES modules. No build step, no framework, no bundler,
no dependencies, no backend. The only third-party code is the Microsoft Clarity
analytics snippet (`assets/js/clarity.js`) and, at the foot of the board and method, Substack's
own subscribe form in a frame (`www.productcompass.pm/embed`). Open `index.html`
through any local server and it runs.

---

## What is here

```
.
├── index.html                 THE BOARD: markup, head, JSON-LD
├── method.html                THE METHOD PAGE: method, caveats, definitions
├── harness/*.html             STATIC HARNESS COMPARISONS: one shell per report
├── data/
│   ├── benchmark.json         GENERATED — board and method data
│   └── harness/*.json         GENERATED — report runs and menu index
├── assets/
│   ├── css/site.css           shared theme tokens and components, responsive + print
│   ├── favicon.svg
│   └── js/
│       ├── theme-boot.js      classic, render-blocking: stamps the theme pre-paint
│       ├── clarity.js         Microsoft Clarity snippet, loaded async (file, not inline: CSP)
│       ├── theme.js           theme state, the toggle, the dark run-colour rule
│       ├── main.js            the board: boot, state, URL sync, section rendering
│       ├── method.js          the method page: renders method/caveats/glossary
│       ├── nav.js             Harness Comparisons disclosure and index metadata
│       ├── report.js          fixed-model report pages and their view tabs
│       ├── format.js          vocabularies, formatters, column model, DOM helpers
│       ├── table.js           leaderboard table: colgroup, sortable head, rows
│       ├── scatter.js         all three maps — one layout function, three axis specs
│       ├── coverage.js        coverage of anonymized bugs or public tasks
│       ├── selector.js        searchable run picker grouped by vendor
│       └── export-png.js      canvas renderer for "Export this view (PNG)"
├── netlify.toml               publish = repo root, asset-stamp command, page rewrites
├── _headers                   security headers, CSP, cache policy
├── robots.txt
├── sitemap.xml
└── og-image.png               social card, 1200×630
```

## Static pages

`/` is the board and nothing else: masthead, headline, the 105-tick rule, the run
picker, the table, the maps, coverage, export, and the key that makes the columns
readable. `/method` is the argument: **The method**, **What this board does not
tell you**, **Definitions**. Both are real HTML files sharing one stylesheet, one
theme system and masthead. Both end on the
same coda: one serif sentence about the newsletter and Substack's subscribe frame,
above the footer, so it sits on every view and never between a reader and a number.

`/harness/<slug>` compares a single model across harnesses. The menu groups the
reports by benchmark and loads its counts from `data/harness/index.json`. Each
report uses the shared table, charts and coverage renderers. Per-run score dots,
row titles and chart whiskers show the observations
under the published means. Terminal-Bench coverage names public tasks. Bug Hunt
Bench coverage uses anonymized indices. The report's cost and time notes explain
what the sources measure, including subtotal costs when Terminal-Bench trials
lack costs. The Mini Harness tag discloses the site author's own harness.
The Terminal-Bench DeepSeek report shows turns only for harnesses with a count for
every published trial. The chart names the omissions, and the Haiku report
explains that only Mini Harness has complete logs. The report shells use the
same CSS tokens and primitives, including a 44 px target
for report tabs and links and a 320 px reflow floor. The board and each report
offer PNG export on every view they render.

The split cost no duplication, because the moved sections were never markup in the
first place: `method`, `caveats` and `glossary` are rendered from
`data/benchmark.json` by `method.js`, exactly as they were rendered by `main.js`
before. Every term on the board that needs a definition links at the anchor for
that definition (`/method#def-cost_bill`, `/method#caveat-2`), built by
`defHref()` / `caveatHref()` in `format.js` and matched by the ids `method.js`
stamps on each term. Nothing on the board hard-codes a `/method` URL.

Netlify serves `method.html` at `/method` by itself, but the rule is written into
`netlify.toml` anyway (a 200 rewrite plus a 301 off `/method.html`), because the
canonical, the sitemap and every link on the board point at the extensionless
path. Old `#method` / `#caveats` / `#glossary` links to the board still work:
`main.js` forwards them to the matching section on `/method`.

## Preview locally

Any static server works; the page fetches `data/benchmark.json`, so `file://`
will not do.

```bash
cd bug-hunt-bench
python -m http.server 8899
# then open http://127.0.0.1:8899/
```

## Where the numbers come from

**Generate all JSON and take measurements printed in the UI from that JSON.**

The file is generated by the private runner's generator, which reads the public scoreboards in
[`results/`](../results/) (this repo) and writes `meta`, `method`, `glossary`, `caveats` and `runs`.
The runner's go-live step regenerates it together with the README leaderboard table,
`assets/leaderboard.png` and `og-image.png`, then commits and pushes; Netlify deploys on push.

The generator also writes `data/harness/` using the published
[Mini Harness benchmarks](https://github.com/phuryn/mini-harness/tree/main/benchmarks).
The Bug Hunt Bench comparison joins each published trial with the private verdicts
and turn receipts. Only fixed bug indices and numeric totals go into public report
data. The two Terminal-Bench reports use the published trial and summary CSVs.

Everything on the page — every score, bar, tick, axis, label, definition and
caveat — is read from that file at runtime. The page contains no duplicated
figures, which is why a data refresh needs no other edit.

A few strings are maintained by hand and are the only things that can drift.
Every one of them is deliberately written without figures, so a data refresh
cannot make them wrong:

| String | Where | When to touch it |
|---|---|---|
| `<title>` and `<meta name="description">` | `index.html`, `method.html` heads | Written without numbers so they cannot go stale. |
| The bridge — "what this is" + the link to `/method` | `index.html` hero | Only if the setup itself changes. |
| The coda — the newsletter sentence beside the subscribe frame | `index.html`, `method.html`, above the footer | Only if the newsletter's pitch changes. The same sentence closes the README. |
| `lastmod` | `sitemap.xml` | Automatic — `build_bench_site_data.py` stamps every `<lastmod>` from `meta.updated` when it regenerates the data. |
| Canonical / og / Twitter / robots / sitemap URLs | `index.html`, `method.html`, `robots.txt`, `sitemap.xml` | The site is at `https://bughunt.productcompass.pm/` (Netlify site `bughuntbench.netlify.app`, custom domain CNAME'd). The URL in every exported PNG is read from the canonical tag, so it follows automatically. |

`dateModified` and `url` inside the JSON-LD block are *also* patched at runtime
from the data file, so the static values there are a fallback, not a
maintenance burden.

## Reading the board (the rules the UI enforces)

- **`fixed` out of 105 is the score.** It counts planted bugs only, verified blind.
- **Every bar is scaled to the longest figure among the rows on screen; the score
  is still out of 105.** The leading run fills its column and every other bar is
  read as a share of the leader, which is the comparison a reader is actually
  making. A 105-unit track put the whole board between 8% and 40% and flattened
  the differences that matter; a fixed 100-unit reference was better and still
  spent a third of the column on nothing. Filtering re-lengthens the survivors on
  purpose — the scale describes what is displayed — and the printed value never
  moves: `42/105` sits at the end of its own bar either way. The sentence that
  says so lives once, as `BAR_SCALE_NOTE` in `format.js`, and is rendered both in
  the key under the table and in the footer of the PNG export, because an
  exported card travels on its own. Change it there and both move.
- **Four bars, four scales, one rhythm.** Bar from the left edge of its column,
  value printed at its end, as on the card. The score bar is the only one that
  carries a run's colour; extras is a grey hatch at half height, scaled against
  extras and never against the score; wall clock and cost are flat neutral grey.
  All four scales come from `barScales()` over the rows being drawn, so the table
  and the PNG export cannot disagree about the geometry. A missing figure and a
  genuine zero both draw no bar at all — every other bar has a 2px floor so the
  cheapest run still shows a tick, and that floor must not invent a mark for a
  run worth nothing.
- **The 105-tick rule is the one place a colour means something.** Every other
  colour on the site identifies a run; these two identify a *state*. A bug fixed
  by at least one model is a **hollow green** tick at two-thirds height; a bug
  nothing has ever fixed is a **solid red** tick at full height. Red and green is
  exactly the pair that collapses for a deuteranope and on a mono printer, so the
  rule never leans on hue: fill and height carry the same distinction, and the
  caption names both marks and shows each one inline, so there is no legend to
  hunt for. The survivors are the story, so they get the heavier mark.
  The two hues are `--tick-fixed` / `--tick-survivor`, one pair per theme, chosen
  against the page surface with the data-viz palette validator rather than by eye:
  light `#2b8f66` / `#9e2b20` (CVD ΔE 11.7, normal-vision 26.8, contrast 3.5:1 and
  6.5:1 on `#eef0f3`), dark `#0b9360` / `#e15247` (CVD ΔE 8.1, normal-vision 27.5,
  4.7:1 and 4.8:1 on `#101419`). Both clear the ΔE ≥ 8 gate; the second channel is
  there because clearing it is not the same as a dichromat reading it at a glance.
  Print re-declares the light pair, so paper never gets the dark steps.
- **Coverage paints one colour per vendor (2026-10-27).** Everywhere else a run
  carries its model's shade of the vendor hue (`color`); the coverage view, on screen
  and in its PNG export, uses the unshaded vendor hue (`vendor_color`, written by the
  generator) through `coverageColor()`, so Sonnet and Opus rows read as the same
  colour and compare tick for tick. Labels, not shades, tell the rows apart there.
- **Five columns: model, fixed, extras, wall clock, cost.** What is *not* on
  the grid is a decision. Partial and claimed-only are zero on most rows and were
  never worth a column of their own; the repo 1 / repo 2 split is how the 105 bugs
  are distributed, not a ranking, and it is not dashboard material. All three stay
  in the data file, are defined on `/method`, and are named in the key under the
  table. Partial and claimed-only are also still in the chart tooltip.
- **A cell shows the number, not what kind of number it is.** The cost tag under
  every dollar figure and the effort status beside every model name were the same
  few words repeated down a column, and a word repeated twenty-five times is
  something a reader steps over on the way to the figures. Both moved into the key
  under the table, where `costSentence()` names the exceptions *for the rows on
  screen* — "Costs are list-rate estimates unless noted: … Grok 4.6 is a
  reconstructed lower bound … Ox Alpha was free" — built from the data, so a new
  arm or a different selection rewrites the sentence rather than dating it. The
  same sentence is baked into the PNG footer.
- **There is no row detail and no `†`.** A caveat, a note or a supersession rides
  on the model cell as a plain `title`: still there for anyone who wants it, no
  marker, no layout cost, and nothing to expand.
- **Wall-time notes.** The board's time cells carry their note as a title, and
  its time map has `flag: null` in `scatter.js`. Every run here shares
  a working machine with other agents, so marking only the runs whose legs recorded
  a peer singled them out. The wall-clock caveat says that in general terms; which
  legs overlapped stays in the receipts (`concurrent_with=` in the metrics CSVs).
  The Bug Hunt Bench comparison marks recorded overlap or contention with a
  broken ring and an asterisk on its time map.
- **Extras are never added to the score, anywhere.** They live in a column group
  headed *Tracked, not scored*, drawn as a hatched grey ghost bar at half the
  height of the score bar and scaled against the highest extras count on screen —
  never against the score. `method[3]` is pulled out as a pull quote directly
  under the table. The card puts extras in the *same* bar as the score, as a faded
  second segment; the site deliberately does not, because on a page where anyone
  can sort by extras that reads as one quantity.
- **A `$` figure is not automatically a bill.** `cost_kind` is still on every row
  in the data and still governs what the reader is told — but it is told once, in
  the generated cost sentence in the key and in the PNG footer, instead of under
  all twenty-five figures. The words are plain: *billed*, *list rate*, *lower
  bound*, *free*, each linked at its own definition.
- **The effort badge is the tier, and only the tier** — MAX / XHIGH / HIGH /
  DEFAULT — linked at its definition, which reads in plain English straight from
  the data file. The old two-word statuses ("first-party tier", "verified
  ceiling", "inert default") asked a reader to hold two independent facts at once
  and came back out scrambled as "inert ceiling", so they are off the grid: what
  DEFAULT means is one sentence in the key. **One exception stays inline** — a
  `clamped` run wears "ran lower" beside its badge, because that is a published
  correction on a single row, and a key cannot carry a correction for a row nobody
  scrolls to.
- **The board prefers a model's own lab's harness.** A model with an active
  native row keeps its active native rows. A model with no active native
  measurement keeps every measured harness. Superseded rows stay in the data
  and receipts as history and count toward headline totals and the survivor count.
  The generator checks that moving rows preserves the union of fixed bug
  indices. The per-run CSV labels moved rows `harness_comparison`.
- **Picker search narrows the list.** The board changes when a reader uses the
  matching-set actions, a checkbox or a preset. The search includes unselected
  runs and matches model, vendor, harness and effort. The DeepSeek model group
  links to its report using the index's `board_model` field.

## Linkable state

Selection, sort and view live in the query string:

```
?preset=featured|all|ceiling|clear     a named preset
?runs=<slug>,<slug>                    an explicit selection (slugs from run ids)
?sort=<column key>&dir=asc|desc        table sort
?view=table|scatter|time|turns|coverage   active view (scatter = score vs cost)
```

`https://…/?preset=ceiling&sort=cost_usd&dir=asc&view=scatter` reloads exactly
what you were looking at.

Every parameter is validated against the live model rather than trusted: a `sort`
key that is no longer a column — an old `?sort=claimed_only` link — is simply not
applied and the board opens on its default sort, and the rewritten URL drops it.
A stale link has to degrade, never throw.

## Themes

Light is the default and is the theme that matches the printed card. Dark is
selected, not flipped: its own surfaces, ink, hairlines and bar grey, chosen
against the dark plate rather than derived from the light values by inversion.
Everything that moves between themes is a custom property at the top of
`site.css`. Paper is always light — the print block re-declares the light tokens
even when the screen is dark.

- **Order of precedence:** a stored choice wins; otherwise the OS setting; the OS
  is followed live while the page is open until the reader picks something.
- **No flash.** `assets/js/theme-boot.js` is the only classic, render-blocking
  script on the page. It stamps `data-theme` on `<html>` before the first paint.
  A module or a `defer`red script runs *after* the page has been painted, and an
  inline `<script>` is not an option: the CSP has no `'unsafe-inline'`.
- There is deliberately **no `@media (prefers-color-scheme: dark)` twin** of the
  dark token block. `theme-boot.js` already resolves the OS preference, so the
  media query could never win, and a second copy of those values would only be a
  set of numbers waiting to drift. (Nothing on the page renders without
  JavaScript anyway — see the `<noscript>` block.)
- The toggle is a real `<button>` with `aria-pressed` and a stable accessible
  name, so it is keyboard-reachable and announces its state.

### Run colours in dark

Run colours come from the data file and are tuned for the light surface, so they
are used **verbatim** wherever they still work — in light, `runColor()` is a
strict no-op. On the dark plate a colour has to be seen before it can identify a
run, so `theme.js` applies one rule: if a hue falls below **2.2:1** against the
dark data surface, keep its OKLCH hue angle, raise chroma to a floor of 0.06, and
raise lightness until it clears **3.5:1**. It is a rule rather than a hand-written
list so a future data refresh cannot slip an invisible colour onto the board
unnoticed.

On the current board that moves exactly two of twenty-one hues:

| Run | Data hue | Dark variant | Contrast vs `--plate` |
|---|---|---|---|
| Grok 4.6 | `#1f242b` | `#5a7294` | 1.1:1 → 3.5:1 |
| DeepSeek V4-Pro | `#2F3E9E` | `#536ace` | 1.9:1 → 3.6:1 |

The chroma floor is what stops Grok 4.6 from being lifted straight into the grey
family: its hue is a near-neutral slate, and a pure lightness lift lands it on top
of Grok 4.5's `#5A6472` (ΔE 1.6, indistinguishable). With the floor applied the
two Grok runs sit ΔE 5.8 apart — which is exactly where the light palette's own
tightest pair sits (`#7FC0D8` ↔ `#9DC0F7`, ΔE 5.9). Dark is no worse separated
than light, which is the bar that matters here; both rely on the same relief,
described at the bottom of this file. Swatches and chart points also carry a
hairline ring (`--chip-ring`) in both themes, which is what keeps a mark's edge
visible on a surface close to its own value.

## The three maps, and the log / linear switch

All three are the same renderer with a different axis spec (`AXES` in `scatter.js`);
adding a measure means adding a spec, not a chart. A spec carries no scale of its
own: `scaledAxis(spec, scale)` applies one and writes the titles that name it.

**Every map has a Log | Linear switch on its x-axis title row, and every map opens on
log (2026-09-29).** Until then cost and turns were logarithmic and wall clock was
linear, on a sentence that said minutes spanned "under sevenfold". They did until
Sonnet 5.5 at max took four hours; the board then spanned 68-fold, the linear time
map pushed most runs into its left fifth, and the sentence under it was false. On
all three measures the board now spans well over an order of magnitude, so log is
the default; linear is one click away because it is the honest picture of
distance - equal steps are equal dollars, minutes or turns.

- **Where it sits.** On the x-axis title row, right-aligned to the plot's edge, inside
  the plate - it was first shipped under the plate, below the caveat paragraph, and was
  not found there. The renderer places it right after the SVG and CSS lifts it onto the
  row; a compact plot (under 620px) has tick labels too close, so it gets its own row
  under the axis. It is rebuilt with the map, so focus is handed back to the button.
- **The on-screen axis title does not name the scale** ("Turns — fewer to the left"):
  the switch beside it does, and a title repeating it read as if the direction should
  flip with the scale. Direction is the same on both. The exported card has no switch,
  so its title does name the scale.
- **One switch per map, not one for the page.** Choosing linear cost does not flip
  wall clock; each map keeps its own choice for the session (`state.scale`).
- **URL:** `?x=log|linear` belongs to the map the link opens on, and is written only
  when it differs from that map's default. Anything else there is ignored. Not kept
  in localStorage: a returning visitor gets the defaults the notes are written for.
- **The sentence under each map is computed** (`scaleSentence`): which scale, and the
  board's actual range on that measure - "from 3.7 min to 253.1 min, a 68-fold
  spread". Never typed, so it cannot go stale the way the sevenfold one did.
- **Ticks.** Log: fixed 1-2-5 ladders per measure (`logTicks`). Linear: from zero,
  on a 1-2-2.5-5 ladder at whatever power of ten gives about one tick per 110px.
  Both use the spec's `tickLabel` ($, thousands separators).
- **Zero.** A run that genuinely cost $0 has no place on a log axis, and the note
  says so and points at the switch; on linear it is plotted at $0. A run with NO
  figure is off both, and the note says which case it is.
- **Export** draws the chosen scale, names it in the title and footer, and a
  non-default scale gets its own file name (`score-vs-time-linear-...png`).
- Measures: **cost** (`cost_usd`); **wall clock** (`wall_min`); **turns** (a model step -
  a tool call or the final answer - counted from each run's own log by
  `tools/bench_turns.py` in the private runner; definition on `/method#def-turns`;
  rows with no countable log carry `turns: null` and are left off that map).

All three mark the good corner (*cheap and strong*, *fast and strong*, *lean and strong*).
The frontier is still computed in the layout but not drawn (removed 2026-08-27).

`caveats[1]` and `caveats[2]` are pulled out and drawn **inside the plate with the
plot**, matched on their opening words with the generator's position as a
fallback, so a reordered data file moves the right sentence rather than a
confidently wrong one. On the time map that sentence is the definition of the
measure — one measure on every row, both repo legs, install excluded — not a
blanket disclaimer, because there is nothing blanket to disclaim; the two things
that bend specific rows are marked on those rows. The exported PNG carries the
first sentence of it plus, when any are shown, the count of flagged runs.

## PNG export

"Export this view (PNG)" renders the **current** view — the live selection, the
live sort, the active tab, **the active theme** — onto a canvas at 2× and
downloads it. Every colour is read from the live custom properties and run
colours go through the same `runColor()` the page uses, so the exported card is
the one on screen; the theme is in the file name so two exports never collide. It draws with
the canvas 2D API rather than rasterising the SVG, because an `<img>`-loaded SVG
cannot reach the page's web fonts and the chart's labels are positioned by
measured text width; a silent font substitution would shift every label. The
layout maths is shared with the on-screen chart (`scatterLayout()` in
`scatter.js`), so the two cannot drift.

Board exports include the score definition, the update date, the selection and
sort, and the canonical URL. The cost note appears where the card shows a
dollar figure. The five views land as
`bug-hunt-bench-{leaderboard|score-vs-cost|score-vs-time|score-vs-turns|coverage}-{theme}-{date}.png`.

Report exports use the same renderer. They carry the report heading, selected
view, harness and run counts, visible measurement notes, and the report's
canonical URL. An asterisk marks a figure or harness with a note. The footer
prints the note and names its harness. The generator records the committer
date of the last commit that touched the report's source folder in Mini Harness. The page and PNG
read it from the report JSON. File names follow `{report-slug}-{view}-{theme}-{date}.png`.

## Deploy to Netlify

1. Push this repo to GitHub (`phuryn/bug-hunt-bench`).
2. In Netlify: **Add new site → Import an existing project** → pick the repo.
3. Netlify reads `netlify.toml`: **build command `python3 bake-seo.py && python3 stamp-assets.py`, publish directory `.`**
   (the repository root — there is nothing to compile, so there is no `/public`),
   plus the `/method` and report rewrites and the `/data` shortcut.
4. Deploy. `_headers` is picked up automatically for security headers and caching.

The CSP in `_headers` allows exactly what the page uses: same-origin scripts and
styles, Google Fonts CSS from `fonts.googleapis.com`, font files from
`fonts.gstatic.com`, `data:`/`blob:` images for the favicon and the PNG export,
and Microsoft Clarity's hosts (`https://*.clarity.ms`, `https://c.bing.com`) in
`script-src`, `img-src` and `connect-src` — Microsoft's documented allowlist,
applied per directive rather than to `default-src` — and Substack's subscribe
document from `www.productcompass.pm` in `frame-src` (without it the coda's frame
is blocked: `default-src 'self'` is the fallback). If you self-host the fonts
later, drop both Google hosts; if you remove Clarity, drop its two hosts and
`assets/js/clarity.js` together; if you remove the coda, drop `frame-src`.

Asset URLs carry the content hash written by `stamp-assets.py`. The cache
revalidates assets after 300 seconds and data after 60 seconds.

### What a search engine reads (`bake-seo.py`, since 2026-12-06)

The board is drawn in the browser, so until 2026-12-06 the served HTML named no model and no score,
and Google found the site only by its own name. `bake-seo.py` runs first in the build and writes,
from `data/benchmark.json`: the `<title>` and meta description (the leaderboard and its current top
three models), their og/twitter copies, the Dataset schema's `dateModified`, the hero lede and date,
and the Featured runs as plain rows inside `#board-head` / `#board-body`. `main.js` clears and redraws
those rows on load and the table stays hidden while `is-loading` is set, so a JavaScript reader sees
the same board as before; a crawler or a reader without JavaScript gets the ranking. It is
idempotent, types no number, and exits non-zero if one of its target elements disappears.

## Open Graph image

`og-image.png` sits at the repo root and all page heads point at
`https://bughunt.productcompass.pm/og-image.png` (1200×630) in the `og:image`
and `twitter:image` tags. To refresh it: open the site **in the light theme**,
select the featured runs, hit **Export this view (PNG)** and crop the top of the
card to a 1200×630 ratio (the full export width, height = width × 630 / 1200).
Light, because a social card is a thumbnail on somebody else's surface and has no
way of knowing which theme that surface is in.

## Data licence

The JSON-LD `Dataset` block declares **MIT** - matching the data in `results/` ("MIT. Use anything; a link back is appreciated.").
not something carried in the data file — change or remove it in `index.html` if a
different licence is intended.

## Accessibility and browser notes

- One `h1` per page, real headings, a real `<table>` with `<caption>`,
  `<th scope>` and explicit ARIA roles (kept so the mobile card layout still reads
  as a table).
- The effort badge is a link at its own definition, with an explicit
  `aria-label`: its tier and (on the clamped row) its two words are separate
  elements with no whitespace between them, which a screen reader would otherwise
  run together into one word.
- Every sortable header is a button; `aria-sort` marks the active column and
  focus returns to that button after the header re-renders.
- Chart points are focusable with the same readout on focus as on hover, and the
  leaderboard is the chart's table-view twin.
- `prefers-reduced-motion` is respected. The print stylesheet drops the controls,
  the tabs and the theme toggle, forces the light tokens on both pages (including
  the tick rule's own pair) and tightens the outer gutters so the date column does
  not clip on paper. Nothing on the board is behind a click any more, so paper
  needs no expansion rule: the key prints with the table, and the key is where the
  cost kinds and the effort badge are explained.
- Colour is never the only channel: every swatch sits beside the run's name, in
  the table, the picker, the chart labels and the chart legend, and every bar
  prints its own value. Several of the per-model colours are close pairs (two
  blues, gold vs terracotta), and they come from the data, so the text is what
  carries identity. Run through a categorical-palette validator, twenty-one
  data-supplied hues fail the colourblind-separation gates in *both* themes and
  no re-ordering can fix that — which is why identity is carried by the labels
  and the table view, and why the dark variants above are held to parity with
  light rather than to a floor the source palette never met.

## Changing CSS or JS

Run `python stamp-assets.py` before committing. It appends a content hash to every local
CSS/JS reference in the HTML, so a changed file becomes a changed URL. Without it a returning
visitor gets the new HTML with a cached copy of the old script, and the board hangs on its
loading state — that happened live on 2026-08-25. The script is idempotent; run it whenever
`assets/` changes.

