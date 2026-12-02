---
name: image-editor
description: Sub-skill of content-creation. Use when manipulating raster images on the command line with ImageMagick 7: masks, color grading, blend modes, compositing layers, shadows, vignettes, sharpening, crops, color management and exports.
---

# Image Editor (ImageMagick 7)

## Core rules

1. **Use `magick` only.** `convert` alone means ImageMagick 6 (Ubuntu 24.04's package) — not acceptable. If `magick` is missing, set up the core tier (`../setup.md`): automatic on the cloud computer, ask first on a person's machine.
2. **Parentheses are layers.** `\( ... \)` builds a layer on its own; `-compose <Mode> -composite` merges it down. `+clone` copies the current image; `-delete`, `+swap`, `-reverse` reorder.
3. ✅ **Normalize first, with the bundled profile** (`SRGB=<content-creation skill dir>/assets/sRGB2014.icc`): `magick in.jpg -auto-orient -intent Relative -black-point-compensation -profile "$SRGB" -depth 16 work.miff`. This *converts* from the embedded profile (Display P3 from iPhones included). Never `-strip` before converting: strip-then-tag skips the conversion silently (verified: P3 (200,120,60) → sRGB (213,115,42) converted; unchanged when stripped first).
4. **Work at 16-bit.** `.miff` or 16-bit PNG intermediates; 8-bit only at export.
5. **A mask is a grayscale image with no alpha.** White shows the top layer. `base top mask -composite` applies it — end every drawn mask with `-alpha off`, or the composite ignores it. Feather with `-blur 0xN`.
6. **Prefer native operators** (`-level`, `-sigmoidal-contrast`, `-modulate`, `-color-matrix`, `-clut`, `-hald-clut`, `-evaluate`, `-morphology`). Use `-fx` only on small images. Build masks and blur plates at low resolution, then resize up.
7. **Never overwrite the input.** Every step writes a new file.
8. ✅ **Measure.** `magick identify -format '%wx%h'`; content bounds `magick f.png -format '%@' info:` (no `-trim`). `%@` trims the corner colour — on a white-cornered mask add `-bordercolor black -border 1` and subtract 1. Then look at the output.

## Quick reference

Verified on ImageMagick 7.1.2-36, 2026-11-20.

| Photoshop | ImageMagick 7 |
|---|---|
| ✅ Layer | `\( file.png ... \)` |
| ✅ Blend mode | `-compose Multiply\|Screen\|Overlay\|PegtopLight\|HardLight\|ColorDodge\|ColorBurn\|Darken\|Lighten\|Difference\|Colorize\|Luminize\|Hue\|Saturate` (`Colorize` = Photoshop's Color; `SoftLight` is broken on 7.1.2-36 — use `PegtopLight`) |
| ✅ Layer opacity | `-channel A -evaluate multiply 0.4 +channel` |
| ✅ Layer mask | `base top mask -composite` (mask without alpha) |
| ✅ Position | `-gravity southeast -geometry +56+56 -composite` |
| ✅ Levels | `-level 5%,95%,1.1` |
| ✅ S-curve | `-sigmoidal-contrast 3x50%` |
| ✅ Hue/Saturation | `-modulate 100,120,100` (brightness, saturation, hue) |
| ✅ Gaussian blur | `-blur 0x8` |
| ✅ Unsharp mask | `-unsharp 0x1+0.8+0.02` |
| ✅ Crop to aspect | `-resize 1080x1350^ -gravity center -extent 1080x1350` |

Full recipes: `photoshop-map.md` — selections, skin masks, luminosity masks, curves, LUTs, split tone, clean plates, frequency separation, dodge and burn, effects, export.

## Gotchas

- `-gravity` and `-compose` stay in effect for every later operator. Reset with `+gravity` and `-compose Over`.
- `-resize WxH` keeps the aspect ratio; `^` fills, `!` stretches, `>` only shrinks. Quote any geometry with `>`, `<`, `^` or `!`.
- `+repage` after `-crop` and `-trim`, or virtual-canvas offsets leak into later composites.
- `-modulate` order is brightness, saturation, hue (100 = unchanged).
- ✅ `-alpha off` is permanent (transparency is lost); `-alpha deactivate` … `-alpha activate` toggles it.
- ✅ `-negate` also negates alpha (transparent becomes opaque) — add `-alpha off` first on any image with transparency.
- ✅ `Dissolve` and `Blend` need `-define compose:args=N`; without it you get 100% of the top layer.
- ✅ `-strip` also removes the ICC profile, so run `-profile "$SRGB"` after it at export.
- ✅ `-shadow` grows the canvas by about 2× sigma on each side. For full-canvas type layers use the same-size shadow (`photoshop-map.md` §9).
- ✅ No default font on a fresh build (`unable to read font`): always pass `-font /path/file.ttf`.
- Write `%%` for a literal percent sign in text (✅ on 7.1.2-36 a lone `%` also renders literally, but older builds expand `%w`-style escapes).
- `mogrify` without `-path` overwrites the originals.
- ✅ Resize in linear light for clean edges: `-colorspace RGB -resize … -colorspace sRGB`.
- ✅ Large blurs are slow, worse on one thread (`Thread:` in `magick -list resource`). A 2-megapixel `-blur 0x60` took over a minute here; the same plate at 25% resolution took 0.6 s.
- Content-aware fill and semantic segmentation are not ImageMagick's: route them (`../routing.md`).
