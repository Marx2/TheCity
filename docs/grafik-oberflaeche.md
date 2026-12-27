# Graphics: UI (HUD, panels, 3D overlays)

Style: “village chronicle” – dark, stained wood with a brass edge for all controls,
parchment for documents (chronicle, newspaper, reports) and for the signs/speech bubbles in the 3D world.

## What has changed
- **Fonts (offline, OFL 1.1)**: Yrsa (serif, headings/body text) and Cantarell (numbers, small labels),
  subset to Latin as woff2 in `client/assets/fonts/` (together ~160 KB, license in `OFL.txt`). No CDNs.
- **Top bar**: coat-of-arms emblem, day/season dial (SVG: outer ring = 4 seasons with a mark for
  today, inside sky with sun/moon according to the time), time large + “season · day · year”, speed buttons
  with pause/play symbols, key figures as symbol chips with detailed tooltips (inhabitants, mood, knowledge ?/✗,
  provisions, coins, diversity), buttons with their own line icons (`client/icons.ts`, all hand-drawn).
- **Person panel**: portrait of the person, **rendered from the real 3D model** (`client/three/portrait.ts`: once into a
  128² render target of the main renderer, cached as a PNG data URL; fallback: SVG face from the look colors). Tabs
  *Now · Character · Knowledge · Life* instead of endless scrolling (the last chosen tab is remembered). Need bars with
  color diamond + percentage, high values marked red; emotion as a symbol; relationships on one line.
- **Building panel**: building symbol (own SVG icons per building kind instead of emoji), same wood/brass look.
- **Overview**: wider, tabs *History · Village Order · Land · Economy · Smithy · Scales of Souls* (the boxes of the other
  modules stay unchanged in the DOM, CSS only shows the active one), key-figure bar (births, deaths, skeptics, keepers),
  history curves with DPR sharpness, area gradient, guide lines, end point.
- **God mode**: card with groups in two columns.
- **Chronicle**: parchment page, kind + date as header line per entry, collapsible with an arrow.
- **Newspaper / reports**: parchment now in a wooden frame, same fonts, symbol buttons. **Bug fix**: Reports used the
  ID `bClose` twice – as a result the × of the building panel closed the reports instead of the panel (now `berClose`).
- **Minimap**: wooden frame with title and north mark, vignette, residents as outlined dots, selected person as a
  golden pin, field of view golden with dark outline. Click/drag to jump unchanged.
- **3D overlays** (`client/three/overlay.ts`): speech bubbles as parchment with border and tip, max. 3 lines, fade in *and*
  out; emotions as “coins” with a highlight and slight bobbing; overlays shrink with camera distance
  (0.74–1.06), emotion symbols are spread apart (no two closer than ~20 px); name tag as a wooden sign;
  building hover shows symbol + name + kind; occupancy badge as a wooden sign with a golden number.
- **Responsive**: 1366×768 checked (button labels → symbols only, fewer chips, narrower panels), large screens
  show everything. Keyboard shortcuts unchanged (help line with key caps, hidden while panels are open).

## Files
Own: `client/style3d.css`, `client/index3d.html`, `client/ui3d.ts`, `client/three/overlay.ts`, `client/icons.ts` (new),
`client/three/portrait.ts` (new), `client/assets/fonts/*` (new), `tools/ui-shots.ts` (new, screenshot and click test),
markup/styles in `berichte.ts`, `zeitung.ts`, `seelen.ts`, `sites.ts` (icons in the jump buttons).
Unchanged in logic: `wohnen.ts`, `economy.ts`, `houses.ts`, `smithy.ts` (styled via CSS only).

Hook lines in foreign files:
- `client/main3d.ts`: `import { setPortraitRenderer } … // [UI]` and `setPortraitRenderer(world.renderer); // [UI]`.
- The `[World]` quality selection in `ui3d.ts` stays; its label is displayed compactly via CSS (`#gfxQ`).

## Test
`bun run tools/ui-shots.ts http://localhost:8475 <folder>` – full screen, all panels and tabs, clicks all buttons
(follow, close, tabs, overview, God mode, chronicle, reports, newspaper incl. older/newer, speed,
minimap jump, keyboard) and reports errors. Result: all buttons ok (the only messages: 404 for
`foliage_n.jpg`/`snow_n.jpg` from the texture area of another agent).

Performance: The HUD draws nothing in WebGL; the portrait costs a single 128² rendering per person (cached).
Overlays: DOM nodes pooled as before; additional work per frame is only one distance calculation per candidate.

## Known gaps
- No permanent building labels (only hover/badges); that would require the scene to have a list of building positions.
- Headless Chromium renders Yrsa at ~13 px with slightly uneven letter spacing (missing subpixel positioning); in
  normal browsers it is inconspicuous.
- If `createPerson` (people.ts, another agent) no longer renders anything standalone in future, the portrait automatically
  falls back to the SVG face.

## Screenshots / measurements
Before: `/tmp/claude-1001/s/436387090875/scratchpad/ui/before/` · After: `/tmp/claude-1001/s/436387090875/scratchpad/ui/after/`
(01-full, 02-agent + tabs, 03-building-*, 04-dashboard + tabs, 05-god, 06-chronik, 07-berichte, 08-zeitung,
09-closeup, 09b-hover, 10-far, 11-bubbles, 12-1366x768-agent).
Headless (software GL, 1600×900): before 6.3 fps / 670 draw calls / 3.2 M triangles, after 7.3 fps / 364 calls / 2.5 M –
the scene values fluctuate because of the parallel work of the other agents; the HUD itself adds no draw calls.
