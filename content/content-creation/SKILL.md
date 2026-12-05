---
name: content-creation
description: Use when editing, retouching, compositing or color-grading a photo, building a social post, ad, thumbnail or marketing graphic, doing a "Photoshop-style" edit from the command line, fixing an area someone marked with a red box, or combining an AI-generated image with headline text, a logo or a diagram.
---

# Content Creation

## Overview

A professional builds a final image as a **stack of layers**, each from the engine best at it, composited once at the end. Never flatten early.

**Runs on** the agent's Linux cloud computer — assume it is fresh, has nothing preinstalled, and may be torn down mid-job (on OmniCommsAI, an AI Teammate's own computer). A laptop works too, for development.

**In this folder:** `image-editor/` (ImageMagick 7, the Photoshop-to-command map) and `rendering-html-to-image/` (exact type and vector layers rendered from HTML) — both usable on their own, and linkable as separate skills.

## Before anything: probe, plan, set up

1. `bash scripts/probe.sh <drive-mount>` — read-only report of what the machine has.
2. Write `stack.md` (below). Its engines decide the setup **tiers** (core / type / cutout).
3. Install only the missing tiers: `setup.md`. AI generation installs nothing on the machine; it goes through your image-generation gateway, called as a tool so its key never lands on the computer.

## Which engine makes each layer

Read `routing.md`. In short: *what is in* the image → the image-generation gateway; exact type → `rendering-html-to-image/render.py --transparent`; pixel-exact work → ImageMagick 7 (`image-editor/SKILL.md`, recipes in `image-editor/photoshop-map.md`).

## Project layout (on persistent storage — on OmniCommsAI, the agent's Shared AI Drive folder)

```
<project>/
  sources/            originals, read-only
  layers/NN-name.png  one file per layer (+ NN-name.mask.png)
  stack.md            the manifest
  proofs/             every proof you looked at
  masters/            lossless composites (16-bit PNG/MIFF)
  exports/<platform>/ final files
```

`stack.md`: one row per layer, bottom to top — number, name, engine, source (prompt + model slug, HTML file, or command), blend, opacity, mask, **status** (`todo`/`done`), then the composite command. Several formats from one layer set = one loop.

**Teardown-safe:** each step writes to the drive, then marks itself `done`. A fresh machine probes, sets up, and resumes at the first `todo` — never regenerating a `done` generator layer.

## Look at every proof yourself

- After each layer and each composite, load the PNG as an image and look. Save it in `proofs/`.
- ✅ **Measure, don't guess:** `magick identify -format '%wx%h'`; content bounds `magick f.png -format '%@' info:`. `%@` trims the *corner* colour, so for a mask whose corner is white, add `-bordercolor black -border 1` first and subtract 1.
- ✅ **Phone check:** `magick master.png -resize 400x proofs/phone.png` — if the headline doesn't read, it fails.
- Dry-run or write-only task: name the exact proof file and what to check in it.

## Red-box revisions

1. Map the box to master coordinates; draw it back on the master to check.
2. Find which **layer** owns the problem; fix it with that layer's engine (content → generator + paste back; text → HTML re-render; tone/"muddy" → local masked adjustment).
3. ✅ Mask = box **inset** by 3× the feather, blurred, clipped to the box. Never grow it outward.
4. Recomposite from `stack.md`; ✅ prove only the box changed: `magick a.png b.png -compose difference -composite -threshold 0 -format '%@' info:`.

## Export

- sRGB with `assets/sRGB2014.icc` embedded, other metadata stripped.
- Sharpen the **photo layer** once after its final resize — never the type or logo.
- Sizes and safe zones: `routing.md` → Export targets.

## Common mistakes

| Mistake | Fix |
|---|---|
| Placeholder coordinates | Measure the image, then write numbers |
| Accepting the generator's whole frame, or clone-patching what it should repaint | Red-box edit, then paste back only the box (`routing.md`) |
| ImageMagick `caption:` for headlines | `render.py --transparent` |
| Sending a real person's photo out | Local edit; background-only crops |
| Blurring a background with the subject in it | Clean plate first (`photoshop-map.md` §6) |
| `-fx` / huge blurs at full resolution | Native operators; build masks and plates at low res |
| Vignette or sharpen before the crop | Per format: crop → vignette → sharpen → export |
| Installing on a person's own machine | Ask first; only the cloud computer installs planned tiers itself |
