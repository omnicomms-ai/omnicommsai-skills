#!/usr/bin/env python3
"""Render an HTML file to PNG with headless Chromium, and verify the result.

The verification is the point. Rendering is easy; the failures are silent:
elements clipped outside the canvas, art positioned by guesswork that never
lines up, padding that looks right on one edge and overflows the other.

Usage:
    render.py --html hero.html --out hero.png --width 1200 --height 630
    render.py --html hero.html --out hero.png --measure ".doc" --measure ".sand"
    render.py --url http://localhost:8000/scene.html --out iso.png --wait-for "window.__ready"
    render.py --html type.html --out type.png --transparent --browser-path /usr/bin/google-chrome

ES modules and WebGL do not work over file:// (CORS + no GPU), so anything using
three.js or import maps must be served over http and loaded with --url:

    python3 -m http.server 8000 &   # from the directory holding the HTML

Exits non-zero if anything overflows the canvas (override with --allow-overflow).

Setup (once):
    python3 -m venv .venv && ./.venv/bin/pip install playwright
    ./.venv/bin/playwright install chromium
"""
import argparse
import json
import pathlib
import sys

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sys.exit("playwright not installed. See the setup block in this file's docstring.")


def main() -> int:
    ap = argparse.ArgumentParser()
    src_group = ap.add_mutually_exclusive_group(required=True)
    src_group.add_argument("--html", help="path to a local HTML file (file://)")
    src_group.add_argument("--url", help="URL to load; required for ES modules / WebGL")
    ap.add_argument("--out", required=True, help="path to write the PNG")
    ap.add_argument("--width", type=int, default=1200, help="CSS px canvas width")
    ap.add_argument("--height", type=int, default=630, help="CSS px canvas height")
    ap.add_argument("--scale", type=int, default=2,
                    help="device scale factor; output px = width*scale")
    ap.add_argument("--measure", action="append", default=[],
                    help="CSS selector to report geometry for (repeatable)")
    ap.add_argument("--full-page", action="store_true",
                    help="capture the whole scroll height instead of the fixed canvas")
    ap.add_argument("--allow-overflow", action="store_true",
                    help="warn instead of failing when content escapes the canvas")
    # A transparent PNG lets a type/logo layer be composited over a photo layer later, instead of
    # baking a background in. Chromium only leaves the canvas clear when the page paints none, so the
    # HTML must not set a background on html or body.
    ap.add_argument("--transparent", action="store_true",
                    help="capture with a transparent background (RGBA PNG); the page must not "
                         "set a background colour on html/body")
    # Cloud computers already carry a browser (e.g. Google Chrome on the AI Employee's VM). Driving it
    # avoids downloading Playwright's own Chromium (~150 MB) on every fresh machine.
    ap.add_argument("--browser-path", default=None,
                    help="path to an existing Chrome/Chromium binary to drive instead of "
                         "Playwright's bundled Chromium, e.g. /usr/bin/google-chrome")
    ap.add_argument("--wait", type=int, default=400, help="ms to settle before capture")
    ap.add_argument("--wait-for", default=None,
                    help="JS expression to poll until truthy, e.g. \"window.__ready\" "
                         "(use for WebGL/async scenes that finish after load)")
    args = ap.parse_args()

    if args.html:
        src = pathlib.Path(args.html).resolve()
        if not src.exists():
            sys.exit(f"no such file: {src}")
        target = src.as_uri()
    else:
        target = args.url
    out = pathlib.Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        # SwiftShader gives headless Chromium a software WebGL backend, so
        # three.js / canvas-3D scenes render without a GPU present.
        browser = p.chromium.launch(
            executable_path=args.browser_path,
            args=[
                "--use-gl=angle", "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
            ],
        )
        page = browser.new_page(
            viewport={"width": args.width, "height": args.height},
            device_scale_factor=args.scale,
        )
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(target)
        if args.wait_for:
            page.wait_for_function(args.wait_for, timeout=30000)
        page.wait_for_timeout(args.wait)
        page.screenshot(path=str(out), full_page=args.full_page,
                        omit_background=args.transparent)

        # Anything sticking outside the canvas is silently cropped in the PNG.
        overflow = page.evaluate(
            """([w, h]) => [...document.querySelectorAll('body *')]
                .filter(e => {
                    const r = e.getBoundingClientRect();
                    if (!r.width || !r.height) return false;
                    if (getComputedStyle(e).visibility === 'hidden') return false;
                    return r.right > w + 1 || r.left < -1 || r.bottom > h + 1 || r.top < -1;
                })
                .map(e => ({
                    el: e.tagName.toLowerCase() +
                        (e.className && typeof e.className === 'string'
                            ? '.' + e.className.trim().split(/\\s+/).join('.') : ''),
                    box: e.getBoundingClientRect().toJSON(),
                }))
                .slice(0, 20)""",
            [args.width, args.height],
        )

        for sel in args.measure:
            boxes = page.evaluate(
                """(sel) => [...document.querySelectorAll(sel)].map(e => {
                    const r = e.getBoundingClientRect();
                    return {top: +r.top.toFixed(1), left: +r.left.toFixed(1),
                            bottom: +r.bottom.toFixed(1), right: +r.right.toFixed(1),
                            w: +r.width.toFixed(1), h: +r.height.toFixed(1)};
                })""",
                sel,
            )
            print(f"measure {sel!r}: {json.dumps(boxes)}")

        browser.close()

    size = out.stat().st_size
    print(f"wrote {out} ({args.width * args.scale}x{args.height * args.scale}px, {size // 1024} kB)")
    if errors:
        print(f"PAGE ERRORS: {errors}")
    if overflow:
        print("OVERFLOW — these escape the canvas and are cropped in the PNG:")
        for o in overflow:
            b = o["box"]
            print(f"  {o['el']}  left={b['left']:.0f} right={b['right']:.0f} "
                  f"top={b['top']:.0f} bottom={b['bottom']:.0f}")
        if not args.allow_overflow:
            return 1
    else:
        print("overflow check: clean")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
