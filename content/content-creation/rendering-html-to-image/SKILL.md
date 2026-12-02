---
name: rendering-html-to-image
description: Use when a raster image asset is needed but no image-generation model is available - blog hero images, OG/social cards, diagrams, infographics, illustrations with text labels, or any artwork that must be exact, on-brand, and re-editable.
---

# Rendering HTML to Image

## Overview

Author the image as HTML/CSS/SVG, then rasterize it with headless Chromium. Produces a real PNG at any resolution with no image model involved.

**Core principle: render, then measure — never eyeball coordinates.** Every failure in this pipeline is silent. Clipped elements just vanish from the PNG.

## When to Use

- No diffusion/image-gen tool is available, but a PNG is needed
- The artwork contains **text labels** — diffusion models mangle text; this renders it crisply
- It must match a site's exact palette, fonts, and gradients
- It should stay editable and version-controlled (a text file, not a binary)
- Diagrams, infographics, hero images, OG cards, charts, badges

**Not for:** photorealism, painterly texture, organic subjects. Say so plainly and suggest a real image model instead — offer to write the prompt.

## Workflow

1. Write the HTML at **CSS pixel** size (e.g. 1200×630), render at `--scale 2` for a 2400×1260 PNG.
2. Run `render.py`. It fails on overflow by default.
3. **Look at the PNG.** The overflow check catches clipping, not ugliness.
4. Iterate. Use `--measure` instead of guessing coordinates.
5. For a layer to composite later, add `--transparent` (RGBA PNG; the page must not set a background on `html`/`body`). `--browser-path PATH` drives an existing Chrome/Chromium instead of Playwright's bundled one.

```bash
./render.py --html hero.html --out hero.png --width 1200 --height 630
./render.py --html hero.html --out hero.png --measure ".doc" --measure ".sand"
```

Common sizes: **1200×630** (OG card, 1.91:1), **2400×1260** (@2x hero), **1080×1080** (square social).

## Measure, Don't Guess

Positioning overlapping art by eye fails silently. To make one element visibly cross another, get both boxes first:

```
measure ".doc":  [{"top": 159, "bottom": 243, ...}]
measure ".sand": [{"top": 218, ...}]   # surface at y=252
```
`243 < 252` — they never touch, no matter how right it looked in the markup. Adjust from the numbers, re-measure, then look.

## Common Mistakes

| Mistake | Fix |
|---|---|
| Absolutely-positioned labels near an edge | They get clipped. Put them in normal flow, or measure the right edge. |
| Checking only one edge | `width:100%` + padding without `box-sizing:border-box` overflows the *other* side. Check both. |
| Assuming fonts are available | Webfonts often aren't installed. Set an explicit stack, or the text silently falls back to serif. |
| Trusting the overflow check alone | It proves nothing is cropped, not that it looks good. Always view the PNG. |
| Guessing overlap coordinates | Use `--measure`. |
| Emitting a bare PNG | Keep the HTML source next to it so the asset can be re-rendered and edited. |

## Quality Notes

- Layer with `z-index` to make foreground objects sit *behind* a shape (e.g. sinking into it).
- Fade a hard edge with an SVG `<mask>` + horizontal gradient instead of letting a block end abruptly.
- Keep the page background matched to where the image will sit, or make it deliberately dark/light for contrast in both themes.
- Add descriptive alt text wherever the image is used — a rendered diagram is invisible to screen readers and search engines.
