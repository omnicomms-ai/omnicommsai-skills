# Routing — which engine makes each layer

> **The rule:** use **AI** when the edit requires understanding *what is in* the image; use
> **ImageMagick** when it requires knowing exactly *what to do to the pixels*. Then **look** — vision
> verifies every result. (Adapted from image-forge, see Credits.)

## Capabilities

| Capability | Engine | How, on the cloud computer |
|---|---|---|
| **Generate a layer** (scene, background, product shot) | kie.ai, through the platform's generation tool | Call the tool with a model slug, prompt, aspect ratio and reference-image file IDs; it writes the result into the project's `layers/` on the drive |
| **Edit content** (repaint garbled AI text, remove an object in front of detail, replace a sky) | kie.ai image-to-image with a **red-box marked reference** (`omnicomms-blog-imagery` §10b) → **paste back** (below) | Never accept the generator's whole frame; only the box comes back |
| **Render a type layer** (headline, logo lockup, diagram, any exact text) | HTML → `rendering-html-to-image/render.py --transparent --browser-path <chrome>` at the final pixel size | Fallback if transparency fails: white text on black, use the red channel as the alpha mask |
| **Background treatment** (mesh, grain, duotone, pattern) | HTML/CSS (`designing-hero-backgrounds`) | Rendered like a type layer |
| **Edit pixels** (masks, grade, blend, shadow, vignette, sharpen, crop, colour) | ImageMagick 7 (`image-editor/`) | `magick` only |
| **Cut out a subject** | `transparent-background` / `rembg` (cutout tier), or Recraft Remove Background / Seedream 5.5 transparent output through kie.ai | Real people: local tool first (see Real people) |
| **Remove a thin defect** (power line, wire, scratch over flat area) | ImageMagick line-kernel recipe (`photoshop-map.md` §7) | OpenCV `cv2.inpaint` is an option — unverified |
| **Composite** | ImageMagick, from `stack.md` | One re-runnable command |
| **View a proof** | the model's own vision | Load the PNG as an image (Read in Claude Code; the platform's view-image tool on the cloud computer) |
| **Export** | ImageMagick | sRGB, `assets/sRGB2014.icc` embedded |

## The generator gateway: kie.ai

- **One gateway, called through a platform tool — never from the machine.** The kie.ai key never lands
  on the cloud computer and never appears in a command line. Tools take **our** model slugs, not
  vendor names.
- **Save immediately.** kie.ai deletes generated media after 14 days; the tool writes every result into
  the drive, and `stack.md` records the file and the prompt.
- **Rate limit:** 20 new tasks per 10 seconds per account. Tasks are asynchronous (callback or poll).
- **Available (checked 2026-11-20):** Nano Banana 2 / 2.1 / Pro; Seedream 5.5 (edits keep unedited
  regions; native transparent backgrounds) / 5.0 / 4.5; GPT Image 2.6 / 2.5 / 2; Flux 2 / 3; Ideogram v3
  (+ edit); Qwen Image 3; Recraft Remove Background; upscalers (Kie up to 8×, Topaz, Recraft).
- **Not available:** mask-based inpainting, outpainting and object-removal endpoints; Photoroom. Do these
  with a red-box edit + paste back.
- **Aspect ratios (Nano Banana):** 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9. Anything else:
  pad to the nearest one, generate, crop back (recipe below).

## Generator edits regenerate the whole frame — always paste back

image-forge measured roughly **40% of pixels drifting outside the marked area** on Nano Banana edits,
even when told to keep everything else. So the generator's output is a *source* for the box, never the
new image:

✅ (verified 2026-11-20, ImageMagick 7.1.2-36: change confined exactly to the box; seam removed by the tone match)

```bash
# gen.png = generator output, already resized to the original's size and aligned.
# Box X0,Y0–X1,Y1 measured on the original; FE = feather.
# 1. Tone-match: scale gen so a strip just inside the box edge matches the original.
R="$((X1-X0))x20+$X0+$((Y0+2))"
read OR OG OB <<< "$(magick orig.png -crop $R +repage -format '%[fx:mean.r] %[fx:mean.g] %[fx:mean.b]' info:)"
read GR GG GB <<< "$(magick gen.png  -crop $R +repage -format '%[fx:mean.r] %[fx:mean.g] %[fx:mean.b]' info:)"
r() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.6f", a/b}'; }
magick gen.png -channel R -evaluate multiply "$(r $OR $GR)" -channel G -evaluate multiply "$(r $OG $GG)" \
  -channel B -evaluate multiply "$(r $OB $GB)" +channel gen-matched.png
# 2. Mask: inset by 3x the feather, blur, then clip to the box — nothing outside the box can change.
magick -size ${W}x${H} xc:black -fill white -draw "rectangle $((X0+3*FE)),$((Y0+3*FE)) $((X1-3*FE)),$((Y1-3*FE))" -blur 0x$FE \
  \( -size ${W}x${H} xc:black -fill white -draw "rectangle $X0,$Y0 $X1,$Y1" \) -compose Multiply -composite -alpha off box.mask.png
# 3. Paste onto the untouched original.
magick orig.png gen-matched.png box.mask.png -composite out.png
# 4. Prove it stayed local. Exit code 1 from compare means "different", not an error.
magick compare -metric AE -fuzz 5% orig.png out.png diff.png
magick orig.png out.png -compose difference -composite -threshold 0 -format '%@\n' info:   # must lie inside the box
```

## Pad to a supported ratio, then crop back

✅ (verified: 1500×500 → 21:9 padded 1500×643 → simulated 1584×672 output → back to 1500×500, no padding leak)

```bash
read OW OH <<< "$(magick identify -format '%w %h' in.png)"
BEST=$(printf '%s\n' 1:1 2:3 3:2 3:4 4:3 4:5 5:4 9:16 16:9 21:9 \
  | awk -F: -v w=$OW -v h=$OH '{d=$1/$2-w/h; if(d<0)d=-d; if(NR==1||d<m){m=d;b=$0}} END{print b}')
RW=${BEST%%:*}; RH=${BEST##*:}
if (( OW*RH >= OH*RW )); then PW=$OW; PH=$(( (OW*RH+RW-1)/RW )); else PH=$OH; PW=$(( (OH*RW+RH-1)/RH )); fi
magick in.png -background '#0a0a0a' -gravity center -extent ${PW}x${PH} +gravity padded.png   # dark pad = clear boundary
# … generate from padded.png at ratio $BEST → gen.png (generator's own size GWxGH) …
read GW GH <<< "$(magick identify -format '%w %h' gen.png)"
CW=$(( OW*GW/PW )); CH=$(( OH*GH/PH ))
magick gen.png -crop ${CW}x${CH}+$(( (GW-CW)/2 ))+$(( (GH-CH)/2 )) +repage -resize "${OW}x${OH}!" back.png
```

## Real people

- A photo of a real person **does not leave the machine without the person's consent.**
- Edit them locally (ImageMagick + the cutout tier). If background content must be generated, send **only
  a background crop or the background with the person masked out**, then composite the person back on
  top from the original pixels. Never let the generator redraw a real face.
- Never push every face to one brightness target: the right value depends on skin tone. Lift by a fixed
  amount (e.g. +0.3–0.5 stop) through a skin mask and compare before/after.

## Export targets

| Target | Size | Keep type and faces out of |
|---|---|---|
| Instagram / LinkedIn feed | 1080×1350 (4:5) | outer ~60 px |
| Stories / Reels | 1080×1920 (9:16) | top ~250 px, bottom ~340 px; on Reels also the right-side button column |
| Facebook cover | 1640×624 | outside the centre ~1110 px (the mobile crop) and the bottom-left profile-picture area |
| OG / link card | 1200×630 | outer ~40 px |

Safe-zone numbers are approximations — **verify against current platform docs** before relying on them.
Export at exactly these sizes so the platform doesn't resize. `blog-to-social` has the wider platform
list and captions.

## Video (later — not part of the skill yet)

kie.ai also carries Veo 3.1, Kling 4.0, Seedance 2.5, Wan 3.0 and Hailuo. The same rules will apply:
gateway through a platform tool, save to the drive immediately, layer and composite rather than
regenerate.

## References

- **grainient** (reference only): not film grain — 16 dark-mode HTML/CSS/WebGL effects (shader gradient,
  vignette overlay, 9-layer box shadows, glassmorphism, bento grids, gradient CTAs) in a lime-accent
  style. Useful for HTML background and card layers. Its shader reference has the noise and FBM but not
  the fragment `main()` that combines the six colour layers. https://github.com/tdimino/claude-code-minoan/tree/main/skills/design-media/grainient

## Credits

Routing rule, frame-drift measurement and paste-back pattern, Nano Banana aspect-ratio list and several
ImageMagick gotchas adapted from **image-forge** and **grainient** by Tom di Mino
(https://github.com/tdimino/claude-code-minoan), MIT License, © 2025-2026 Tom di Mino. Written in our own
words; no files copied.
