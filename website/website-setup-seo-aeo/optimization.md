# Page speed optimization: what worked, what broke, how to check

Learned on the OmniCommsAI marketing site, 2026-12-02: a pre-rendered React
site (Vite, one HTML file per route, served by a Cloudflare Worker). Each
entry says what the problem was, the fix, and the trap. Read the traps: two
of these fixes shipped a visible regression before the check that would have
caught it existed.

## Results, and what they do and do not prove

Home page, PageSpeed Insights, staging.

| Run | Mobile perf | FCP | LCP | TBT | Speed Index | Desktop perf |
|---|---|---|---|---|---|---|
| Before | 58 | 1.8 s | 5.5 s | 540 ms | 6.7 s | not measured |
| After the first round | 74 | 1.2 s | 2.6 s | 800 ms | 4.8 s | 88 |
| After the style fix and font preload | 69 | 1.4 s | 2.2 s | 950 ms | 9.3 s | 95 |

- LCP more than halved and desktop reached 95. Those held across runs.
- **Mobile score moves several points between runs with no code change.**
  Never report one run as the result. Run it three times and quote the range.
- **TBT went up, not down, on mobile** (540 to 950 ms), and Speed Index got
  worse on the last run. Not yet diagnosed. The suspects are below under
  "Still open". Do not claim a fix for a number you have not seen improve.
- SEO shows 69 on staging because of the deliberate `noindex`. That is the
  staging setup working, not a fault.

## What each PageSpeed line turned out to mean

| Line in the report | Actual cause here |
|---|---|
| Reduce unused JavaScript (915 KiB) | One script holding every page of the site |
| Largest Contentful Paint 5.5 s | An autoplaying YouTube embed on the first screen |
| Render-blocking requests | Two stylesheets, then seven after a bad split |
| Use efficient cache lifetimes | Two rules both setting `Cache-Control` (see below), then third-party scripts |
| Layout shift 0.15 (desktop) | The heading font arriving late and re-wrapping the headline |
| Page is blocked from indexing | Staging `noindex`, on purpose |

Open the row in the report before guessing. The estimate next to a line is
not the cause.

## 1. One script per page

**Problem.** Every page imported at the top of the router, so one 1.5 MB
script (440 KB compressed) was downloaded and run by every page.

**Fix.**
- The router maps each route to `() => import('./Page')`. The entry script
  awaits the page's import, then mounts. The pre-rendered HTML is on screen
  the whole time, so nothing is blank while it loads.
- The pre-render reads Vite's manifest (`build.manifest: true`) and writes
  `<link rel="modulepreload">` for that page's own chunks into its `<head>`,
  so they download alongside the entry script and not after it. Delete the
  manifest from `dist/` when done.
- Result: home 440 KB to about 170 KB compressed; a small page about 80 KB.

**Traps.**
- **Anything on every page must not import the page list.** The nav imported
  the file that defined all feature pages (for their labels), which pulled
  every page into every download. Keep a tiny index file (slug and label,
  no imports) for the nav and the router, and make the build fail if it and
  the real pages disagree.
- A file that lists many pages is one chunk. To get one download per page,
  each page needs its own file, loaded through `import.meta.glob`.
- Check the result, do not assume it: list the built chunks by compressed
  size and read what the home page's `<head>` actually links.

## 2. Styles: do not split per page unless the stylesheets are isolated

**What happened.** Splitting JavaScript per page also split CSS per page.
Pages turned grey and a phone frame lost its styling, on staging, because
pages had been borrowing rules from other pages' stylesheets: theme colours
defined in the home page's file, a component's styles loaded only by one
page that used it, two files setting the same class with equal specificity
so that load order decided the winner.

**Fix that held.** `build.cssCodeSplit: false`: one site stylesheet. Then
the pre-render joins the base theme and that file into a single
content-hashed file, so each page waits on exactly one stylesheet request.
About 60 KB compressed, cached for good after the first page.

**Rules.**
- Splitting CSS is only safe when every component imports the styles it
  needs and no rule depends on another file being loaded. Prove that first.
- A pre-rendered page must link its stylesheet in `<head>`. CSS that a
  script fetches later arrives after the markup is on screen: unstyled
  flash, then a jump.
- Where two files style one class with equal specificity, make the intended
  winner explicit with a more specific selector. Do not rely on file order.

## 3. Third-party scripts off the critical path

- **Analytics**: import it on demand and only when the browser is idle
  (`requestIdleCallback`, with a timer fallback). It was 133 KB compressed
  inside the entry script. Queue the pageview with the address read at call
  time, and swallow a failed load (ad blockers).
- **Embedded video above the fold**: an autoplaying YouTube iframe was the
  LCP element and brought the player's scripts with it. `loading="lazy"`
  does nothing for something already on screen. Replace it with the video's
  own thumbnail, kept on the site as a small image, and a play button that
  swaps in the player on click.
  This is a facade, so the rule in SKILL.md still applies: a facade is fine
  for a hero or secondary video **only if** the VideoObject, poster, title
  and description are pre-rendered. On a watch page the player must exist
  on load.

## 4. Fonts

- Serve `.woff2`. Two heading fonts were `.otf` and `.ttf` at 35 to 71 KB
  each; the woff2 copies are 15 and 17 KB. `fontTools` converts them
  (`TTFont(src); font.flavor = "woff2"; font.save(dst)`); check the glyph
  count matches afterwards.
- A frozen, compiled stylesheet does not need editing to change a font file:
  declare the same `@font-face` (family, weight, style) again in a stylesheet
  that loads later. The later declaration wins and the old files are never
  fetched.
- **Preload the fonts used on the first screen**
  (`<link rel="preload" as="font" type="font/woff2" href="…" crossorigin>`).
  Without it the headline paints in a fallback font and re-wraps when the
  real one arrives. That was the whole 0.15 layout shift. `crossorigin` is
  required even for a same-site font, or the file is fetched twice.

## 5. Cache headers on Cloudflare static assets

**The bug.** In `_headers`, every rule that matches a path is applied, not
the first. `/*` set `Cache-Control: max-age=0` and `/assets/*` set
`max-age=31536000, immutable`, so every asset was sent
`max-age=0, must-revalidate, max-age=31536000, immutable` and browsers
cached nothing. Check with `curl -sI` on a real asset, not by reading the
file.

**Fix.**
- Set `Cache-Control` only in rules whose paths cannot overlap, and never in
  `/*`. A path with no rule gets Cloudflare's default for static files,
  which revalidates every time: correct for HTML.
- Put hashed build output in its own folder (`build.assetsDir: 'build'`) and
  cache that for a year, `immutable`.
- Fixed-name files (logo, fonts, base stylesheet) get a week, not a year. To
  change one sooner, change its address (`theme.css?v=3`).
- What PageSpeed still lists under cache lifetimes after this is third-party
  scripts, which the site does not control.

## 6. Small things that cost real problems

- **Link preview image.** The build prefixed the site origin to an image
  address that was already absolute, producing `https://site.comhttps://…`.
  Only prefix a path that starts with `/`. Read the built `og:image`, and
  remember the share buttons point at production, so a preview cannot work
  until the page exists there.
- **Clicks before the script has loaded.** A button whose behaviour is added
  by JavaScript is a plain link until the page's script runs, and with
  per-page loading that gap is longer. A small inline script can hold such a
  click and hand it over when the component mounts.
- **Invisible, clickable menu.** A closed mobile menu hidden with
  `visibility: hidden` had a child set to `visibility: visible`, which
  overrides the parent. Its links stayed live across the top of every page
  and stole taps. Use `visibility: inherit` on children.
- **Accessibility items PageSpeed flagged, and their fixes**: add a `<main>`
  landmark; keep heading levels in order (an `h4` before any `h3` fails);
  make tap targets at least 24 px; do not put `role="tablist"` on a group of
  plain buttons. Contrast failures are a design decision: raise them with
  the owner before changing colours.

## How to check, before pushing

A green build proves none of this. These four checks each caught something a
build and a screenshot of one page did not.

1. **Computed-style diff against a reference build.** Build the last known
   good commit into a scratch folder (`git archive <sha> | tar -x`, link
   `node_modules`, build, serve on another port). For every page, at desktop
   and phone widths, record the computed style of each element and diff the
   two. This is the check that would have stopped the CSS regression. Expect
   noise from animated properties.
2. **Text diff of every page.** Keep the Markdown twins from before a
   refactor and diff them after. A page moved to a new file should differ by
   nothing.
3. **Hit-test sweep.** At phone size, call `elementFromPoint` across the
   first screen and fail if anything from a closed menu or hidden layer is
   on top. Then tap the controls that were reported broken.
4. **Network read, in a real browser.** List the stylesheets and scripts a
   page actually requested, with sizes. This is how duplicate stylesheet
   downloads and a font fetched twice show up.

Also: throttle the connection and click early, to test the gap before the
script loads.

## Still open on that site

- Mobile TBT of 800 to 950 ms and 5.9 s of main-thread work. Suspects, none
  confirmed: the page is mounted with `createRoot`, which re-renders the
  whole pre-rendered page instead of hydrating it; the voice widget's script
  from another origin; analytics landing inside the measured window.
- 266 KB of unused JavaScript remains, likely React itself plus those two.
- "Improve image delivery" (83 KB) and "Legacy JavaScript" (20 KB) were not
  investigated.
- Text contrast fails the accessibility check and is the owner's call.
