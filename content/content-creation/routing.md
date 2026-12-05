# Routing — which engine makes each layer

> **The rule:** use **AI** when the edit requires understanding *what is in* the image; use
> **ImageMagick** when it requires knowing exactly *what to do to the pixels*. Then **look** — vision
> verifies every result. (Adapted from image-forge, see Credits.)

## Capabilities

| Capability | Engine | How, on the cloud computer |
|---|---|---|
| **Generate a layer** (scene, background, product shot) | an image model, through your image-generation gateway's tool | Call the tool with a model, prompt, aspect ratio and reference images; save the result into the project's `layers/` at once |
| **Edit content** (repaint garbled AI text, remove an object in front of detail, replace a sky) | an image-to-image model with a **red-box marked reference** (below) → **paste back** (below) | Never accept the generator's whole frame; only the box comes back |
| **Render a type layer** (headline, logo lockup, diagram, any exact text) | HTML → `rendering-html-to-image/render.py --transparent --browser-path <chrome>` at the final pixel size | Fallback if transparency fails: white text on black, use the red channel as the alpha mask |
| **Background treatment** (gradient mesh, grain, duotone, pattern) | HTML/CSS, rendered like a type layer | Vary the treatment between pieces so a set never looks like one template |
| **Edit pixels** (masks, grade, blend, shadow, vignette, sharpen, crop, colour) | ImageMagick 7 (`image-editor/`) | `magick` only |
| **Cut out a subject** | `transparent-background` / `rembg` (cutout tier), or a background-removal model through the gateway | Real people: local tool first (see Real people) |
| **Remove a thin defect** (power line, wire, scratch over flat area) | ImageMagick line-kernel recipe (`photoshop-map.md` §7) | OpenCV `cv2.inpaint` is an option — unverified |
| **Composite** | ImageMagick, from `stack.md` | One re-runnable command |
| **View a proof** | the model's own vision | Load the PNG as an image (Read in Claude Code; the platform's view-image tool on the cloud computer) |
| **Export** | ImageMagick | sRGB, `assets/sRGB2014.icc` embedded |

## The image-generation gateway

- **One gateway, called as a tool — never from the machine.** Its API key never lands on the cloud
  computer and never appears in a command line (on OmniCommsAI, AI Teammates call the platform's image
  tool).
- **Save immediately.** Gateways commonly expire generated media after days or weeks; save every result
  into the project, and record the file, model and prompt in `stack.md`.
- **Respect its rate limit,** and expect tasks to be asynchronous (callback or poll).
- **Typical models:** Google Nano Banana, ByteDance Seedream, OpenAI GPT Image, Flux, Ideogram, Qwen Image
  — plus background removal and upscalers. Capabilities differ by model and gateway.
- **If your gateway has no mask-based inpainting, outpainting or object removal,** do them with a red-box
  edit + paste back (below).
- **Aspect ratios (Google Nano Banana):** 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9. Anything
  else: pad to the nearest one, generate, crop back (recipe below).

## Red-box marked edits

To change one area of an image with an image-to-image model:

1. Draw a **red rectangle** around the area on a **copy** of the image.
2. Send the marked copy as the reference image, at the highest resolution the model offers.
3. Send **only the edit instruction**, never the original generation prompt — re-sending it invites a full
   re-imagining. The shape that works: *"Reproduce the attached image exactly. Only edit the red marked
   area. <the change>. Remove the red rectangle itself. Keep everything else the same."*
4. Paste back only the box (next section), and check the result.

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
Export at exactly these sizes so the platform doesn't resize. For other networks and formats, check each
platform's current published spec.

## Video (later — not part of the skill yet)

Gateways also carry video models (Google Veo, Kling, Seedance, Wan, Hailuo). The same rules will apply:
call the gateway as a tool, save results immediately, layer and composite rather than regenerate.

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
