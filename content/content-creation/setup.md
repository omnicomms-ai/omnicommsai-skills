# Setup — the machine the skill runs on

**Target:** the AI Employee's Linux cloud computer (today an Orgo Ubuntu desktop VM: you are `root`,
working directory `/root/Desktop`, `apt-get` works, Google Chrome is present). There is **no computer
template**, so assume a fresh machine every time, and assume it can be **torn down mid-job**.
A Mac running Claude Code is only the development harness.

## 1. Probe first (read-only)

```bash
bash <skill>/scripts/probe.sh <drive-mount>
```

✅ (ran on macOS 2026-11-20; not yet run on Orgo — that baseline is a pending plan task). It reports
OS release, architecture, sudo/apt, `magick`/`convert` with versions, ImageMagick resource limits,
Python + Playwright, Chrome/Chromium, rembg / transparent-background / OpenCV, ffmpeg, fonts, free
disk and memory, and whether the Shared AI Drive is mounted. It changes nothing and always exits 0.

## 2. Plan the tiers from the job

The job's `stack.md` names each layer's engine. Install only the tiers those engines need:

| Tier | Needed when the plan has… | Contains |
|---|---|---|
| **core** | always | ImageMagick 7 + `assets/sRGB2014.icc` (bundled) |
| **type** | a text / HTML / diagram layer | Python 3 + Playwright (python package). Drive the machine's **existing Chrome** with `render.py --browser-path <chrome>`; no bundled Chromium download |
| **cutout** | a subject cutout | a background-removal model and its weights. `transparent-background` (InSPyReNet, ~170 MB weights) or `rembg`. image-forge reports rembg's `gradio` dependency broke in May 2026 — **their claim, unverified** |
| ~~inpaint~~ | — | **Deferred.** LaMa: code Apache-2.0, official weights unlicensed (Apache-2.0 only as declared by a Hugging Face uploader), 381 MB + PyTorch, wrappers stale. Thin defects → the ImageMagick line-kernel recipe; content → the generator with paste-back |

AI generation installs **nothing** on the machine: it goes through the platform's kie.ai tool (see
`routing.md`). Model-weight downloads are part of a tier, never fetched mid-edit.

Say the plan out loud before starting ("This job needs core + type; setting those up first").

## 3. Install flow (bundles not built yet — this is the target procedure)

```
our R2 bucket            pinned, checksummed archive per tier   <tier>@<ver>.tar.zst + .sha256
      │ first time this employee needs the tier
      ▼
employee's drive folder  .tools/<tier>@<ver>.tar.zst            kept permanently
      │ every boot / remount
      ▼
machine local disk       unpacked working copy — this is what runs
```

1. If `.tools/<tier>@<ver>.tar.zst` is missing from the employee's folder, copy it from our R2 bucket.
2. Verify the SHA-256 against the platform's pinned value (a corruption guard).
3. Unpack to local disk (e.g. `/opt/omni-tools/<tier>`), never run from the drive: the drive is network
   storage and thousands of small reads at startup are slow.
4. `source /opt/omni-tools/env.sh` — sets `PATH`, `PLAYWRIGHT_BROWSERS_PATH`, model-cache paths and the
   ImageMagick limits below.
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
  Check the effect with `magick -list resource`. (Unverified on Ubuntu — confirm during the Orgo probe.
  A `policy.xml` limit can be lower-only: an environment variable cannot raise a policy ceiling, so if
  the probe still shows the low values, ship our own `policy.xml` via `MAGICK_CONFIGURE_PATH`.)
- Check thread use too (`Thread:` in `-list resource`); large blurs are slow on one thread.

## 5. Teardown-safe jobs

- The whole project lives in the **employee's folder on the Shared AI Drive** — never only on the
  machine's disk.
- Every `stack.md` row has a `status` (`todo` / `done`). A step writes its output to the drive, then
  marks itself `done`, before the next step starts.
- On a fresh machine: probe → set up the tiers the remaining `todo` rows need → resume at the first
  `todo` row. Never regenerate a `done` generator layer (it costs credits and rolls a different image).

## 6. Fonts and colour

- Fonts come from the brand kit in the Shared AI Drive; register them with fontconfig
  (`~/.fonts/` + `fc-cache -f`) or reference the file directly (`-font /path/brand.ttf`, `@font-face`).
- The sRGB profile is bundled: `assets/sRGB2014.icc`. Never rely on an OS path for it.
