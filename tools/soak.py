#!/usr/bin/env python3
"""soak.py - leave the built site replaying for a while and watch for growth.

    python3 tools/build_site.py && python3 tools/soak.py                 # 10 minutes, last real day at 60x
    python3 tools/soak.py --minutes 2 --query "?replay=founding-night&speed=60" --size 390x844

Once a minute it prints: JS heap after a forced collection, draw calls and triangles of the last
frame, geometries / textures / shader programs held by the renderer, DOM element count, name tags,
people in the room, and frames drawn in that minute. At the end it prints every console error,
page error and failed request. Exit code 1 if there were any, or if the heap grew by more than
--max-growth-mb between the second sample and the last.

It uses software WebGL (SwiftShader), like shoot.py: the frame counts say nothing about real
hardware. What it can show is a leak: numbers that keep climbing from loop to loop.
Needs: pip install playwright, and a Chrome/Chromium binary (set CHROME to its path if needed).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import shoot  # noqa: E402  (reuses its static server and Chrome lookup)

PROBE = """() => { if (window.gc) gc(); const S = window.__office, r = S.world ? S.world.renderer.info : null; const f = window.__frames; window.__frames = 0;
  return { heap_mb: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    calls: r ? r.render.calls : 0, tris: r ? r.render.triangles : 0, geometries: r ? r.memory.geometries : 0, textures: r ? r.memory.textures : 0,
    programs: r && r.programs ? r.programs.length : 0, dom: document.getElementsByTagName('*').length, tags: document.querySelectorAll('.tag').length,
    people: S.director ? S.director.people.size : 0, mode: S.mode, recording: S.recId, frames: f }; }"""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--minutes", type=float, default=10)
    ap.add_argument("--query", default="?replay=last-real-day&speed=60")
    ap.add_argument("--size", default="1440x900")
    ap.add_argument("--max-growth-mb", type=float, default=8.0)
    args = ap.parse_args()
    from playwright.sync_api import sync_playwright

    if not shoot.DIST.exists():
        print("dist/ missing: run python3 tools/build_site.py first", file=sys.stderr)
        return 2
    httpd, port = shoot.serve(False)
    w, h = (int(x) for x in args.size.split("x"))
    flags = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl",
             "--no-sandbox", "--enable-precise-memory-info", "--js-flags=--expose-gc"]
    problems: list[str] = []
    samples: list[dict] = []
    with sync_playwright() as p:
        exe = shoot.find_chrome()
        browser = p.chromium.launch(headless=True, args=flags, **({"executable_path": exe} if exe else {}))
        page = browser.new_page(viewport={"width": w, "height": h})
        page.on("console", lambda m: problems.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") and "GL Driver Message" not in m.text else None)
        page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))
        page.on("requestfailed", lambda r: problems.append(f"request failed: {r.url}"))
        page.on("response", lambda r: problems.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)
        page.goto(f"http://127.0.0.1:{port}/agent-office/{args.query}", wait_until="load")
        page.wait_for_function("window.__office && window.__office.ds", timeout=60000)
        page.evaluate("() => { window.__frames = 0; const tick = () => { window.__frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }")
        t0 = time.time()
        while True:
            s = page.evaluate(PROBE)
            s["at_s"] = round(time.time() - t0)
            samples.append(s)
            print(json.dumps(s), flush=True)
            left = args.minutes * 60 - (time.time() - t0)
            if left <= 0:
                break
            time.sleep(min(60, left))
        browser.close()
    httpd.shutdown()
    for line in problems:
        print("PROBLEM", line)
    print("console/network problems:", len(problems))
    grew = 0.0
    if len(samples) >= 3 and samples[1]["heap_mb"] is not None:
        grew = samples[-1]["heap_mb"] - samples[1]["heap_mb"]
        print(f"heap after warm-up: {samples[1]['heap_mb']} MB -> {samples[-1]['heap_mb']} MB ({grew:+.1f} MB); "
              f"draw calls {min(s['calls'] for s in samples)} to {max(s['calls'] for s in samples)}; "
              f"geometries {samples[1]['geometries']} -> {samples[-1]['geometries']}; textures {samples[1]['textures']} -> {samples[-1]['textures']}")
    return 1 if problems or grew > args.max_growth_mb else 0


if __name__ == "__main__":
    sys.exit(main())
