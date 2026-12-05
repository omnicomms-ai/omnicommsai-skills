# Photoshop → ImageMagick 7 recipe map

> **Verified on ImageMagick 7.1.2-36 (Q16-HDRI) on 2026-11-20.** Every ✅ recipe was run on synthetic test images, exited 0, and its output was checked by eye and with `identify`/`-format`. ⏸ means untested because it needs `rembg`, which is not installed. Recipes fixed during verification carry a "Fixed:" note. **This build has two broken blend modes: `SoftLight` (50% gray over 50% gray gives white) and `DarkenIntensity` (returns black). Use `PegtopLight` for soft light.** Recipes marked "(merge pass)" were added and verified the same way later on 2026-11-20. `$SRGB` = `<content-creation skill dir>/assets/sRGB2014.icc` (bundled).

Conventions:
- ✅ `in.png` is the working image. Get its size first:
  ```bash
  read W H <<< "$(magick identify -format '%w %h' in.png)"
  ```
- ✅ `+clone -fill X -colorize 100` makes a solid layer the same size as the current image, so you don't need W/H.
- ✅ `-compose` is a sticky setting: everything after it uses the same mode. Set it on every composite.
- Output always goes to a new file.

## 1. Layers and stacking

| Photoshop | Recipe | Why |
|---|---|---|
| ✅ Add a layer | `magick base.png \( top.png -resize 50% \) -compose Over -composite out.png` | The parentheses build the layer on its own, then `-composite` merges it down |
| ✅ Position a layer | `... -gravity southeast -geometry +56+56 -composite` | gravity is the anchor, geometry the margin. Reset with `+gravity` |
| ✅ Many layers at offsets | `magick base.png \( logo.png -repage +120+80 \) \( text.png -repage +64+900 \) -background none -flatten out.png` | `-flatten` stacks every layer at its page offset in one pass. Fixed: `-page +X+Y file` before each input put **every** layer at the last offset on 7.1.2; `-repage` inside parentheses offsets only that layer |
| ✅ Group with its own adjustments | `\( top.png -modulate 100,80 -blur 0x1 \)` | Adjustments inside the parentheses affect only that layer |
| ✅ Duplicate a layer | `+clone`, or `-clone 0` | Copy the last image, or image 0 |
| ✅ Reorder | `+swap`, `-reverse`, `-delete 1` | Move layers around in the stack |

## 2. Blend modes (`-compose <mode>`)

| Photoshop | ImageMagick | Typical use |
|---|---|---|
| ✅ Normal | `Over` | Default |
| ✅ Multiply | `Multiply` | Shadows, vignette, darken textures |
| ✅ Screen | `Screen` | Light leaks, glow, lightening |
| ✅ Overlay / Soft Light / Hard Light | `Overlay` / `PegtopLight` / `HardLight` | Contrast, dodge and burn, high-pass sharpening, toning. Fixed: `SoftLight` is broken on 7.1.2-36 (50% gray over 50% gray gives white); `PegtopLight` is a correct soft light |
| ✅ Linear Light / Vivid Light / Pin Light | `LinearLight` / `VividLight` / `PinLight` | Strong texture blends |
| ✅ Color Dodge / Color Burn | `ColorDodge` / `ColorBurn` | Punchy highlights and shadows |
| ✅ Linear Dodge (Add) / Linear Burn | `LinearDodge` / `LinearBurn` | Additive light |
| ✅ Darken / Lighten | `Darken` / `Lighten` | Pick per channel. `LightenIntensity` picks per pixel. Fixed: `DarkenIntensity` returns solid black on 7.1.2-36, so don't use it |
| ✅ Difference / Exclusion | `Difference` / `Exclusion` | Alignment checks, proving what changed |
| ✅ Hue / Saturation | `Hue` / `Saturate` | Swap one component |
| ✅ Color | `Colorize` | Recolor while keeping luminance (sky, product color) |
| ✅ Luminosity | `Luminize` | Apply sharpening or contrast without shifting colors |
| ✅ Layer at N% (any adjustment) | `-compose Blend -define compose:args=30 -composite` | Mixes 30% of the top over the base |

## 3. Opacity

| Need | Recipe | Why |
|---|---|---|
| ✅ Layer opacity | `\( top.png -alpha set -channel A -evaluate multiply 0.4 +channel \)` | Scales the existing alpha, keeping soft edges |
| ✅ Dissolve | `-compose Dissolve -define compose:args=40 -composite` | One-step opacity for an opaque layer |
| ✅ Screen layer at N% | `\( leak.jpg -evaluate multiply 0.4 \) -compose Screen -composite` | With Screen, darkening the layer weakens it. This is cleaner than alpha |

## 4. Masks and selections

A mask is a grayscale image the same size as the base, **with no alpha channel**. White shows the top layer. On 7.1.2, `-draw` adds an alpha channel, and a mask that has one makes the three-image composite show the top layer everywhere. End every drawn mask with `-alpha off`.

| Photoshop | Recipe | Why |
|---|---|---|
| ✅ Layer mask | `magick base.png top.png mask.png -composite out.png` | The three-image composite blends top over base through the mask |
| ✅ Mask to alpha | `magick top.png mask.png -alpha off -compose CopyOpacity -composite cut.png` | A cutout layer you can position and shadow |
| ✅ Alpha to mask | `magick cut.png -alpha extract mask.png` | Reuse a cutout as a mask |
| ✅ Marquee, feathered | `magick -size ${W}x${H} xc:black -fill white -draw "roundrectangle 40,30 640,330 24,24" -blur 0x16 -alpha off mask.png` | Draw the mask 2× the blur larger than the target **when the area must be fully covered**. For a red-box fix that must not touch anything outside the box, do the opposite: inset by 3× the blur and clip to the box (`../routing.md`, paste-back). Fixed: without `-alpha off` the mask kept the alpha that `-draw` adds, and the composite ignored it |
| ✅ Graduated filter | `magick -size ${W}x${H} gradient:white-black grad.png` | Darken the sky or fade into the text area |
| ✅ Color Range | `magick in.png -alpha off -fuzz 12% -fill black +opaque "#7fa3c8" -fill white -opaque "#7fa3c8" mask.png` | Selects every pixel near a sampled color |
| ✅ Magic Wand (contiguous) | `magick in.png -fuzz 10% -fill red -draw "color 200,30 floodfill" -fill black +opaque red -fill white -opaque red mask.png` | Flood fill from a seed point you measured |
| ✅ Highlights luminosity mask | `magick in.png -colorspace Gray -function Polynomial 1,0,0 hi.png` | u² weights the bright tones |
| ✅ Shadows luminosity mask | `magick in.png -alpha off -colorspace Gray -negate -function Polynomial 1,0,0 sh.png` | Inverted, then squared. `-alpha off` first: `-negate` also inverts transparency (merge pass) |
| ✅ Midtones luminosity mask | `magick in.png -colorspace Gray -function Polynomial -4,4,0 mid.png` | 4u(1−u) peaks at 50% gray |
| ✅ Feather | `mask.png -blur 0x8` | Soft transition |
| ✅ Refine Edge (tighten) | `mask.png -blur 0x2 -level 40%,60%` | Removes a soft halo and keeps a smooth edge |
| ✅ Expand / contract | `-morphology Dilate Disk:3` / `-morphology Erode Disk:3` | Grow or shrink the selection |
| ✅ Intersect / add / subtract masks | `a.png b.png -compose Multiply` / `Lighten` / `MinusSrc` `-composite` | Mask arithmetic. `MinusSrc` gives a minus b |
| ✅ Skin mask (merge pass) | `magick in.png -resize 600x -colorspace YCbCr -separate \( -clone 0 -threshold 20% \) \( -clone 0 -threshold 92% -negate \) \( -clone 1 -threshold 30.2% \) \( -clone 1 -threshold 49.8% -negate \) \( -clone 2 -threshold 52.2% \) \( -clone 2 -threshold 67.8% -negate \) -delete 0-2 -evaluate-sequence Min -morphology Open Disk:3 -resize "${W}x${H}!" subject.mask.png -compose Multiply -composite -threshold 50% -alpha off skin.mask.png` | Skin chroma (Cb 77–127, Cr 133–173 of 255) with a brightness floor and ceiling, built at low resolution, kept inside the subject. The luma floor stops dark-brown hair matching; white shirts fail the chroma range. Skin-tone independent: chroma, not brightness |
| ✅ Face box (merge pass) | `magick skin.mask.png -define connected-components:verbose=true -connected-components 8 null: \| awk '/gray\(255\)/ && $4+0 > max { max = $4+0; box = $2 } END { print box }'` → e.g. `301x342+450+470` | The largest skin blob. `%@` would include stray fringe pixels at edges; connected components ignores them. If hands or arms show, check the box on a proof and pick the blob nearest the top of the subject |
| ⏸ untested — needs rembg. Select Subject | `rembg i in.png cut.png && magick cut.png -alpha extract subject.png` | Only `rembg` (or the generator) can do semantic segmentation |
| ✅ Check a mask visually | `magick in.png \( mask.png -background red -alpha shape -channel A -evaluate multiply 0.5 +channel \) -compose Over -composite qa.png` | Red overlay. Open it with Read before using the mask |

## 5. Adjustment layers

✅ For a masked adjustment, apply it to a clone, then mask it: `magick in.png \( +clone <ADJUST> \) mask.png -composite out.png`.

| Photoshop | Recipe | Why |
|---|---|---|
| ✅ Levels | `-level 4%,96%,1.08` | Black point, white point, gamma |
| ✅ Output levels (faded blacks) | `+level 3%,100%` | Lifts the black floor: a film or matte look |
| ✅ Auto Levels / Auto Contrast | `-auto-level` / `-contrast-stretch 0.3%x0.3%` | Clips 0.3% at each end instead of hard extremes |
| ✅ S-curve | `-sigmoidal-contrast 3x50%` | Contrast without clipping. `+sigmoidal-contrast` reduces contrast |
| ✅ Arbitrary curve | `magick -define gradient:direction=east -size 256x1 gradient:black-white -fx "u<0.5?2*u*u:1-2*(1-u)^2" curve.png && magick in.png curve.png -clut out.png` | Build the curve on a tiny 256 px LUT with `-fx`, then apply it fast with `-clut` |
| ✅ Curve on one channel | `magick in.png curve_r.png -channel R -clut +channel out.png` | A per-channel curve (cross-processing, color fixes) |
| ✅ Brightness/Contrast | `-brightness-contrast 8x12` | A quick linear adjustment |
| ✅ Exposure +1 stop | `-colorspace RGB -evaluate multiply 2 -colorspace sRGB` | Multiply in linear light, the way a camera would |
| ✅ Shadows/Highlights (lift shadows) | `magick in.png \( +clone -gamma 1.4 \) \( -clone 0 -colorspace Gray -negate -function Polynomial 1,0,0 -blur 0x20 \) -composite out.png` | A gamma lift through a soft shadow mask |
| ✅ Hue/Saturation | `-modulate 100,115,100` | Brightness, saturation, hue. A hue of 100 means no shift |
| ✅ Vibrance (approximation) | `magick in.png \( +clone -modulate 100,140 \) \( -clone 0 -colorspace HSL -channel G -separate +channel -negate \) -composite out.png` | Boosts the least-saturated pixels most. Add a skin mask to protect faces |
| ✅ Color Balance / channel mixer | `-color-matrix "1.06 0 0  0 1.01 0  0 0 0.90"` | Warm: red up, blue down. Fast and exact |
| ✅ Photo Filter (warming) | `\( +clone -fill "#ec8a00" -tint 100 \) -compose Blend -define compose:args=18 -composite` | Tints the midtones and leaves white and black alone, at 18% strength. Fixed: `-tint 18` does not mean 18% strength. Values under 100 crush the midtones toward black (`-tint 0` is not a no-op), so tint fully and blend |
| ✅ Black & White mixer | `-color-matrix "0.5 0.4 0.1  0.5 0.4 0.1  0.5 0.4 0.1" -colorspace Gray` | Custom channel weights. Red-heavy weights flatter skin |
| ✅ Gradient Map | `\( +clone -colorspace Gray +level-colors "#1f3b47","#ffd9a8" \)` | Shadows map to the first color, highlights to the second |
| ✅ Split toning | `magick in.png \( +clone \( +clone -colorspace Gray +level-colors "#1f3b47","#ffd9a8" \) -compose PegtopLight -composite \) -compose Blend -define compose:args=30 -composite out.png` | A teal and cream "cinematic" tone at 30% strength. Fixed: `SoftLight` (broken on 7.1.2-36) washed the image out |
| ✅ Color Lookup (save a look) | `magick hald:8 id.png`, grade `id.png` with any chain into `look.png`, then `magick in.png look.png -hald-clut out.png` | Bakes any grade into a reusable LUT, giving the same look on every image. Color-only operations; blurs and vignettes don't carry over |
| ✅ Color Lookup from a .cube file | `magick in.png cube:look.cube -hald-clut out.png` | Needs IM 7.1+ with the cube coder. Check `magick -list format \| grep -i cube` |

## 6. Filters

| Photoshop | Recipe | Why |
|---|---|---|
| ✅ Gaussian Blur | `-blur 0x8` | Radius 0 lets ImageMagick pick it from the sigma |
| ✅ Motion Blur | `-motion-blur 0x14+30` | The angle is in degrees |
| ✅ Radial (spin) blur | `-rotational-blur 4` | Spin or zoom energy |
| ✅ Lens / field blur through a map | `magick in.png map.png -compose Blur -define compose:args=14 -composite out.png` | Blur scales with the map: white blurs fully, black stays sharp (pixel-level grain still softens slightly) |
| ✅ Tilt-shift map | `magick -size ${W}x${H} gradient:white-black \( +clone -flip \) -compose Lighten -composite -level 60%,100% tilt.png` | A real sharp band (280 of 1350 rows at 60%) that blurs toward the top and bottom. Fixed (merge pass): `-level 50%,100%` made a V, so only one row was sharp |
| ✅ Portrait background blur — clean plate first (merge pass) | `magick subject.mask.png -morphology Dilate Disk:12 -alpha off grown.mask.png` then `magick in.png -resize 25% \( +clone \( grown.mask.png -resize 25% -negate \) -alpha off -compose CopyOpacity -composite -channel RGBA -blur 0x15 +channel -background '#808080' -alpha remove \) \( grown.mask.png -resize 25% \) -compose Over -composite -blur 0x6 -resize "${W}x${H}!" bg-blur.png` then `magick bg-blur.png in.png subject.mask.png -compose Over -composite out.png` | Fill behind the (slightly grown) subject from its surroundings, blur, then put the sharp subject back. Measured glow beside the subject: +14.6 levels with the plain map blur, +3.8 with the clean plate. Built at 25% because it is blurred anyway: 0.6 s instead of over a minute |
| ✅ Portrait blur through a map (simple) | map = `subject.png -negate -blur 0x6`, then apply the Blur compose | Quick, but the blurred background pulls subject colour into a glow just outside the edge. Prefer the clean plate |
| ✅ Unsharp Mask | `-unsharp 0x1+0.8+0.02` | Radius × sigma + amount + threshold. The threshold spares smooth skin |
| ✅ High Pass sharpening | `magick in.png \( +clone \( +clone -blur 0x3 \) -compose Mathematics -define compose:args=0,-1,1,0.5 -composite \) -compose Overlay -composite out.png` | Sharpens edges only. Use `PegtopLight` for a gentler result (Fixed: was `SoftLight`, which is broken on 7.1.2-36) |
| ✅ Clarity / local contrast | `-local-contrast 20x15`, or `-unsharp 0x24+0.35+0` | Midtone punch without a crunchy look |
| ✅ Reduce Noise | `-wavelet-denoise 2%`, `-statistic Median 3x3`, `-selective-blur 0x3+8%` | Wavelet keeps detail best. Selective blur only touches low-contrast areas |
| ✅ Add grain | `magick in.png \( +clone -fill gray50 -colorize 100 -attenuate 0.35 +noise Gaussian -colorspace Gray -blur 0x0.4 \) -compose Overlay -composite out.png` | Monochrome film grain. Put it on the background after blurring so it doesn't look plastic |

## 7. Retouching

| Photoshop | Recipe | Why |
|---|---|---|
| ✅ Clone Stamp / patch | `magick in.png \( +clone -roll +0-310 \) patch_mask.png -composite out.png` | Copies clean pixels from 310 px below into the mask. Works only over flat, repeating texture |
| Healing / Content-Aware Fill / Generative Fill | **Route to the generator.** Mark a red box on a copy, do a red-box marked edit at the model's highest resolution (`../routing.md` → Red-box marked edits), then **paste only the box back** onto the original (`../routing.md`) | ImageMagick can't invent content, and the generator redraws the whole frame. Real people: see `../routing.md` |
| ✅ Frequency separation: split | `magick in.png -blur 0x6 low.png && magick in.png low.png -compose Mathematics -define compose:args=0,-1,1,0.5 -composite high.png` | Color and tone in `low`, texture in `high` |
| ✅ Frequency separation: recombine | `magick low_edit.png high.png -compose Mathematics -define compose:args=0,1,1,-0.5 -composite out.png` | The exact inverse of the split |
| ✅ Skin smoothing | `magick in.png \( +clone -selective-blur 0x4+10% \) skin_mask.png -composite out.png` | Smooths blotches and keeps pores and edges. Keep it subtle |
| ✅ Dodge & burn | `magick in.png \( +clone -fill gray50 -colorize 100 -fill gray68 -draw "circle 900,700 900,880" -fill gray34 -draw "circle 300,1200 300,1500" -blur 0x60 \) -compose PegtopLight -composite out.png` | A 50% gray layer: lighter shades dodge, darker shades burn. Fixed: `SoftLight` (broken on 7.1.2-36) turned the whole frame near-white |
| ✅ Brighten a face only | `\( +clone -gamma 1.15 \) face_mask.png -composite`, with the mask multiplied by `-colorspace Gray -level 75%,92% -negate` | Use the skin mask (§4) feathered with `-blur 0x8` as `face_mask.png`. The highlight guard keeps white shirts from blowing out. Lift by a fixed amount, never to one brightness target: the right value depends on skin tone |
| ✅ Remove a thin line over flat sky (merge pass) | `magick in.png -morphology Close Rectangle:1x17 closed.png`; sky mask = flood fill of `closed.png` from top-row seeds minus the subject; `magick in.png -alpha off -grayscale Rec709Luma -morphology BottomHat Rectangle:1x17 -threshold 2% sky.mask.png -compose Multiply -composite -morphology Dilate Disk:3 -blur 0x1.5 -alpha off line.mask.png`; `magick in.png closed.png line.mask.png -composite out.png` | A 1×17 vertical kernel removes thin, roughly horizontal dark lines and is fast (0.4 s at 2 MP; disk kernels are very slow). Build the sky mask from the line-free copy so the line can't split it. Measured: max leftover 1.4/255 (was 141/255). Fixed (merge pass): `-threshold 4%` + `Disk:2` left a visible ghost. Only over flat areas; route the rest. OpenCV `cv2.inpaint` (Telea) is an alternative — unverified, not installed |

## 8. Transforms

| Photoshop | Recipe | Why |
|---|---|---|
| ✅ Crop to an aspect ratio | `-resize 1080x1350^ -gravity center -extent 1080x1350` | Fills the frame and trims the overflow without stretching |
| ✅ Face-centred crop (merge pass) | From the face box `FWxFH+FX+FY` (§4): `S=$((FH*3))` (clamp to the image), `X=$((FX+FW/2-S/2))`, `Y=$((FY+FH/2-S*42/100))`, clamp both to the image, then `-crop ${S}x${S}+${X}+${Y} +repage -resize 1200x1200` | Head and shoulders with the face centre 42% from the top. Draw the face box and crop box on a proof before exporting |
| ✅ Subject-aware crop | Measure the subject with `magick subject.png -format '%@' info:`, then `-crop WxH+X+Y +repage` | Center on what matters, not on the canvas. Fixed: `-trim -format '%@'` always reports a +0+0 offset, because the box is measured after the trim |
| ✅ Rotate / straighten | `-background none -rotate 1.5`, then crop. `-deskew 40%` for documents | Straighten horizons |
| ✅ Perspective (mockups) | `magick mock.png \( screen.png -alpha set -virtual-pixel transparent +distort Perspective "0,0 x1,y1  $W,0 x2,y2  $W,$H x3,y3  0,$H x4,y4" \) -background none -layers merge +repage out.png` | Measure the four target corners on the mockup first |
| ✅ Liquify | Not available. `-distort Shepards "x1,y1 x2,y2  0,0 0,0  $W,0 $W,0  0,$H 0,$H  $W,$H $W,$H"` moves control points crudely | Use the generator for body or face reshaping. Fixed: a single pair moves the **whole** image; pin the corners with identity pairs |
| ✅ Image Size, downscale | `-colorspace RGB -filter Lanczos -resize 1080x -colorspace sRGB` | Resizing in linear light keeps fine edges from darkening |
| ✅ Upscale | `-filter Lanczos -resize 200%` only interpolates. For real detail, regenerate at 4K with the generator | ImageMagick can't add detail |
| ✅ Place a Smart Object (vector) | `magick -density 300 -background none logo.svg -resize 600x logo.png` | Rasterize at the final size. The renderer depends on the SVG delegate, so prefer `rendering-html-to-image` |

## 9. Layer styles and effects

| Photoshop | Recipe | Why |
|---|---|---|
| ✅ Drop shadow | `magick layer.png \( +clone -background black -shadow 60x8+0+6 \) +swap -background none -layers merge +repage out.png` | Opacity × blur + offset. The canvas grows, so merge, then `+repage` |
| ✅ Outer glow | Same, with `-background "#ffd27a" -shadow 80x14+0+0` | A shadow with no offset in a light color |
| ✅ Stroke (outline) | `magick layer.png -bordercolor none -border 12 \( +clone -alpha extract -morphology Dilate Disk:5 -background white -alpha shape \) +swap -compose Over -composite out.png` | Dilate the alpha, color it, put it under the layer. The border keeps it from clipping at the edges |
| ✅ Inner shadow | `magick layer.png \( +clone -alpha extract -negate -blur 0x6 -roll +4+4 -background black -alpha shape -channel A -evaluate multiply 0.6 +channel \) -compose Atop -composite out.png` | Atop clips the shadow to the layer's own shape |
| ✅ Vignette (strong) | `magick in.png \( +clone -fill white -colorize 100 -background black -vignette 0x$((W/6)) +level 35%,100% \) -compose Multiply -composite out.png` | Edges fade to 35% gray. Strong — moody looks only. The centre is only ~0.88, so it also darkens the middle slightly. Apply it **per final crop** |
| ✅ Vignette (subtle) (merge pass) | `magick -size ${W}x${H} xc:white -background black -vignette 0x$((W/5)) +level 72%,100% vig.png`, then `-compose Multiply` it over the photo | Measured on 1080×1350: centre 0.99, edge midpoints 0.90, corners 0.86. The default for social posts |
| ✅ Soft shadow for a full-canvas type layer (merge pass) | `magick type.png -alpha extract \( +clone -blur 0x3 -evaluate multiply 0.45 \) \( -clone 0 -blur 0x18 -evaluate multiply 0.35 \) -delete 0 -compose Lighten -composite \( +clone -fill black -colorize 100 \) +swap -alpha off -compose CopyOpacity -composite type-shadow.png`, then composite `type-shadow.png -geometry +0+4` under `type.png` | A tight plus a wide shadow from the type's own alpha. Same canvas size as the type layer (verified 1080×1350 in and out), so positions don't shift — unlike `-shadow` |
| ✅ Light leak | `magick in.png \( leak.jpg -resize "${W}x${H}!" -evaluate multiply 0.4 \) -compose Screen -composite out.png` | Use the base's measured size. `%[fx:w]` inside the parentheses refers to the leak itself |
| ✅ Color overlay | `\( +clone -fill "#0b3d91" -colorize 100 \) -compose Blend -define compose:args=25 -composite` | Brand tint at 25% |

✅ **Correction to a widely shared snippet:** `\( +clone -fill black -colorize 100 -background white -vignette 0x50 \) -compose Multiply` makes a **black center**. The vignette layer must be white in the middle.

## 10. Type

| Need | Recipe | Why |
|---|---|---|
| ✅ Headlines, any brand type (merge pass) | **Use `rendering-html-to-image`:** `render.py --html type.html --out type.png --width 1080 --height 1350 --scale 1 --transparent --browser-path <chrome> --measure .headline`, then composite `type.png` with `-compose Over` | Real kerning, weights, line breaks and emoji. The page must not paint a background on `html`/`body`. Verified: RGBA output, transparent corner, composites cleanly. Fallback: render white text on black and use the red channel as the alpha mask |
| ✅ Small labels, watermark text | `magick -background none -fill white -font ./brand.ttf -pointsize 28 label:"© Example Co" tag.png` | Fine for a single short line |
| ✅ Wrapped body copy | `-size 600x200 caption:"..."`, or `-pointsize 28 -size 600x caption:"..."` | Fixed: `caption:` picks a size only when you give both width and height; with width alone it wraps at the current pointsize (default 12). `pango:` markup has no delegate in this build (`magick -list format \| grep -i pango` shows `---`) |

## 11. Export and color management

| Need | Recipe | Why |
|---|---|---|
| ✅ Normalize on import | `magick in.jpg -auto-orient -intent Relative -black-point-compensation -profile "$SRGB" -depth 16 work.miff` | Fixes the rotation and converts to sRGB once, at the start, from whatever profile is embedded — including Display P3 from iPhones (merge pass: P3 (200,120,60) → sRGB (213,115,42)). Never `-strip` first: that skips the conversion |
| ✅ Strip metadata, keep the profile | `-strip -profile "$SRGB"` | `-strip` alone removes the profile too, and colors then shift in some browsers |
| ✅ JPEG for photos | `-depth 8 -quality 88 -sampling-factor 4:2:0 -interlace Plane` | Small and progressive |
| ✅ JPEG for text-heavy graphics | `-quality 92 -sampling-factor 4:4:4` | Stops color fringing on white type |
| ✅ JPEG under a size cap | `-define jpeg:extent=480KB` | ImageMagick searches for the quality that fits |
| ✅ PNG | `-define png:compression-level=9`. Use `PNG8:out.png` for flat graphics | Lossless. PNG8 for small flat art |
| ✅ WebP | `-quality 82 -define webp:method=6`. Lossless: `-define webp:lossless=true` | Web delivery |
| ✅ Output sharpening | `-unsharp 0x0.6+0.8+0.015` after the final resize, once | Sharpening before a resize is wasted, or causes halos |
| ✅ Verify the export | `magick identify -format '%f %wx%h %[colorspace] q=%Q icc=%[icc:description]\n' out.jpg` | Confirms the size, colorspace, quality and embedded profile |
| ✅ Batch | `magick mogrify -path exports/ -resize 1080x *.png` | **Always pass `-path`.** Without it, `mogrify` overwrites the originals |

## Improving this map

When you run a recipe:
1. Check the output with Read.
2. If it works, mark it ✅ in place.
3. If it doesn't, fix it and add a one-line note of what was wrong.
4. Add any new technique to the section where it belongs.
