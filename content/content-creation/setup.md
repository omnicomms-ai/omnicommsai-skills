# Setup — the machine the skill runs on

**Target:** the agent's Linux cloud computer — typically an Ubuntu desktop VM where you have root, `apt-get`
works and a browser such as Google Chrome is present. Assume **nothing is preinstalled** (no prepared
image), that every machine may be fresh, and that it can be **torn down mid-job**. A laptop running an agent
works for development.

## 1. Probe first (read-only)

```bash
bash <skill>/scripts/probe.sh <drive-mount>
```

✅ (verified on macOS; run it once on your own Linux image and keep the output as your baseline). It
reports OS release, architecture, sudo/apt, `magick`/`convert` with versions, ImageMagick resource limits,
Python + Playwright, Chrome/Chromium, rembg / transparent-background / OpenCV, ffmpeg, fonts, free
disk and memory, and whether the project drive is mounted. It changes nothing and always exits 0.

## 2. Plan the tiers from the job

The job's `stack.md` names each layer's engine. Install only the tiers those engines need:

| Tier | Needed when the plan has… | Contains |
|---|---|---|
| **core** | always | ImageMagick 7 + `assets/sRGB2014.icc` (bundled) |
| **type** | a text / HTML / diagram layer | Python 3 + Playwright (python package). Drive the machine's **existing Chrome** with `render.py --browser-path <chrome>`; no bundled Chromium download |
| **cutout** | a subject cutout | a background-removal model and its weights. `transparent-background` (InSPyReNet, ~170 MB weights) or `rembg`. image-forge reports rembg's `gradio` dependency broke in May 2026 — **their claim, unverified** |
| ~~inpaint~~ | — | **Deferred.** LaMa: code Apache-2.0, official weights unlicensed (Apache-2.0 only as declared by a Hugging Face uploader), 381 MB + PyTorch, wrappers stale. Thin defects → the ImageMagick line-kernel recipe; content → the generator with paste-back |

AI generation installs **nothing** on the machine: it goes through the image-generation gateway, called as
a tool (see `routing.md`). Model-weight downloads are part of a tier, never fetched mid-edit.

Say the plan out loud before starting ("This job needs core + type; setting those up first").

## 3. Install flow (recommended)

```
your bundle store        pinned, checksummed archive per tier   <tier>@<ver>.tar.zst + .sha256
(object storage you control)
      │ first time this agent needs the tier
      ▼
agent's drive folder     .tools/<tier>@<ver>.tar.zst            kept permanently
      │ every boot / remount
      ▼
machine local disk       unpacked working copy — this is what runs
```

1. If `.tools/<tier>@<ver>.tar.zst` is missing from the agent's drive folder, copy it from your bundle store.
2. Verify the SHA-256 against the pinned value (a corruption guard).
3. Unpack to local disk (e.g. `/opt/skill-tools/<tier>`), never run from the drive: a network drive makes
   thousands of small reads at startup slow.
4. `source /opt/skill-tools/env.sh` — sets `PATH`, `PLAYWRIGHT_BROWSERS_PATH`, model-cache paths and the
   ImageMagick limits below.

Without a bundle store, install the same pinned versions from upstream (apt, PyPI, the ImageMagick
AppImage) — slower on every fresh machine, but the same result.
5. Re-run the probe and confirm each planned tier now reports present.

Pinned versions everywhere, so a rebuilt machine produces the same pixels as the one torn down.

**Who may install:** on the cloud computer, installing the planned tiers is part of the job. On a
person's own machine, ask first — never install unasked.

## 4. ImageMagick 7 on Ubuntu

- Ubuntu 24.04's `imagemagick` package is **ImageMagick 6** (`convert`, no `magick`). Check
  `apt-cache policy imagemagick`; use apt only if the candidate is ≥ 7.
- Otherwise use the official ImageMagick 7 AppImage at a pinned version, unpacked with
  `./magick --appimage-extract` and run as `squashfs-root/AppRun` — no FUSE needed (many VMs lack it).
- Ubuntu's `policy.xml` ships low resource limits (memory, area, width/height) that make 4K or
  24-megapixel edits fail. Override per process instead of editing system files:
  ```bash
  export MAGICK_MEMORY_LIMIT=4GiB MAGICK_MAP_LIMIT=8GiB MAGICK_AREA_LIMIT=512MP \
         MAGICK_DISK_LIMIT=16GiB MAGICK_WIDTH_LIMIT=32KP MAGICK_HEIGHT_LIMIT=32KP
  ```
  Check the effect with `magick -list resource`. (Unverified on Ubuntu — confirm with the probe on your image.
  A `policy.xml` limit can be lower-only: an environment variable cannot raise a policy ceiling, so if
  the probe still shows the low values, ship our own `policy.xml` via `MAGICK_CONFIGURE_PATH`.)
- Check thread use too (`Thread:` in `-list resource`); large blurs are slow on one thread.

## 5. Teardown-safe jobs

- The whole project lives on the **agent's persistent drive** (on OmniCommsAI, its Shared AI Drive folder) —
  never only on the machine's disk.
- Every `stack.md` row has a `status` (`todo` / `done`). A step writes its output to the drive, then
  marks itself `done`, before the next step starts.
- On a fresh machine: probe → set up the tiers the remaining `todo` rows need → resume at the first
  `todo` row. Never regenerate a `done` generator layer (it costs credits and rolls a different image).

## 6. Fonts and colour

- Fonts come from your brand kit on the persistent drive; register them with fontconfig
  (`~/.fonts/` + `fc-cache -f`) or reference the file directly (`-font /path/brand.ttf`, `@font-face`).
- The sRGB profile is bundled: `assets/sRGB2014.icc`. Never rely on an OS path for it.
