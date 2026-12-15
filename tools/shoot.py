#!/usr/bin/env python3
"""shoot.py - load the built site in headless Chromium and take screenshots.

    python3 tools/build_site.py && python3 tools/shoot.py            # the standard set into docs/screens/
    python3 tools/shoot.py --only overview --out /tmp/shots          # one shot somewhere else

Serves dist/ under /agent-office/ (the GitHub Pages sub-path), uses software WebGL
(SwiftShader), and prints every console error and failed request. Exit code 1 if any.
Needs: pip install playwright, and a Chromium/Chrome binary (set CHROME to its path if
`playwright install chromium` is not possible).
"""
from __future__ import annotations

import argparse
import http.server
import os
import shutil
import socketserver
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

SHOTS = {
    # name: (query string, viewport, wait ms, actions)
    "overview":   ("?replay=founding-night&at=2026-12-12T09:36:00Z&speed=0&hour=15&still", (1440, 900), 5000, []),
    "agent-card": ("?replay=founding-night&at=2026-12-12T09:41:30Z&speed=0&hour=15&still&agent=office-builder", (1440, 900), 5000, []),
    "chat":       ("?replay=founding-night&at=2026-12-12T09:24:40Z&speed=0&hour=15&still&agent=researcher", (1440, 900), 9000, ["zoom-meet"]),
    "night":      ("?replay=founding-night&at=2026-12-12T10:13:00Z&speed=0&hour=22.5&still", (1440, 900), 5000, []),
    "live":       ("?mode=live&hour=10&still", (1440, 900), 5000, []),
    "quiet":      ("?hour=17.6&still", (1440, 900), 6000, []),      # what a first-time visitor sees when no shift ran in 24 h
    "real-day":   ("?replay=last-real-day&t=0.03&speed=0&hour=11&still", (1440, 900), 6000, []),   # the real log of the last day with shifts
    "quiet-mobile": ("?hour=11&still", (390, 844), 6000, []),
    "agents":     ("agents/", (1440, 900), 1500, []),               # the generated Agents page (no 3D scene)
    "mobile":     ("?replay=founding-night&at=2026-12-12T09:36:00Z&speed=0&hour=15&still", (390, 844), 5000, []),
    "mobile-card": ("?replay=founding-night&at=2026-12-12T09:41:30Z&speed=0&hour=15&still&agent=lead", (390, 844), 5000, []),
}
FIXTURE_NOW = "2026-12-13T14:20:30Z"
# A made-up live log used only to exercise every state in a screenshot. It is written into a
# temporary copy of dist/, never into activity/. Screens made from it are named *-fixture.png.
FIXTURE = [
    ("scout", "14:07:10", "start", "Verify application postings (12 rows)", None, None),
    ("scout", "14:12:40", "step", "Verify application postings (12 rows)", "4 of 12 rows checked", None),
    ("scout", "14:18:05", "step", "Verify application postings (12 rows)", "8 of 12 rows checked", None),
    ("radar", "13:58:00", "start", "Daily market-event brief", None, None),
    ("radar", "14:19:40", "done", "Daily market-event brief", "23 events reviewed, 4 adjudicated, brief written", None),
    ("atlas", "14:02:00", "start", "Crawl health check and hiring summary", None, None),
    ("atlas", "14:09:30", "blocked", "Crawl health check and hiring summary", "pharma-talent-atlas could not be cloned in this session", None),
    ("checker", "13:50:00", "start", "Verify 6 unverified claims", None, None),
    ("checker", "14:15:00", "step", "Verify 6 unverified claims", "4 of 6 claims checked", None),
    ("checker", "14:18:30", "say", "Verify 6 unverified claims", "2 claims in yesterday's digest are contradicted by their sources. Details are in the ledger.", "librarian"),
    ("scribe", "12:52:00", "start", "Draft answers for one priority role", None, None),
    ("scribe", "13:20:00", "done", "Draft answers for one priority role", "1 role: 3 answers drafted, 2 prompts for Emma", None),
    ("chief", "04:15:00", "start", "Daily office report", None, None),
    ("chief", "04:41:00", "done", "Daily office report", "30 shifts reviewed: 27 done, 2 blocked, 1 missed; 2 issues filed", None),
    ("librarian", "12:40:00", "start", "Write the start-here digest", None, None),
    ("librarian", "12:58:00", "done", "Write the start-here digest", "digest written: 2 deadlines, 9 shifts, 3 items for Emma", None),
    ("radar-ingest", "14:16:00", "start", "ingest workflow run", "in progress", None),
    ("atlas-crawl", "13:30:00", "start", "crawl workflow run", "in progress", None),
    ("atlas-crawl", "13:52:00", "blocked", "crawl workflow run", "run failed", None),
    ("trialwatch-daily", "11:00:00", "start", "daily workflow run", None, None),
    ("trialwatch-daily", "11:04:00", "done", "daily workflow run", "run succeeded", None),
]


def write_fixture(dist: Path) -> None:
    import json
    by: dict[str, list] = {}
    for agent, hm, ev, task, detail, to in FIXTURE:
        st = {"start": "working", "step": "working", "say": "chatting", "done": "done", "blocked": "blocked"}[ev]
        by.setdefault(agent, []).append({"ts": f"2026-12-13T{hm}Z", "agent": agent, "event": ev, "state": st, "task": task,
                                         "detail": detail, "talking_to": to, "artifact_url": None, "run_id": f"fixture-{agent}",
                                         "source": "github" if "-" in agent else "shift"})
    for agent, rows in by.items():
        d = dist / "activity" / "agents" / agent
        d.mkdir(parents=True, exist_ok=True)
        (d / "2026-12-13.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows))
        (d / "index.json").write_text(json.dumps({"agent": agent, "days": {"2026-12-13": {"count": len(rows), "last_ts": rows[-1]["ts"]}}}))


def find_chrome() -> str | None:
    for c in (os.environ.get("CHROME"), "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
              shutil.which("google-chrome"), shutil.which("chromium")):
        if c and Path(c).exists():
            return c
    return None


def serve(fixture: bool = False) -> tuple[socketserver.TCPServer, int]:
    tmp = Path(tempfile.mkdtemp(prefix="agent-office-www-"))
    if fixture:
        shutil.copytree(DIST, tmp / "agent-office")
        write_fixture(tmp / "agent-office")
    else:
        (tmp / "agent-office").symlink_to(DIST, target_is_directory=True)

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(tmp), **k)

        def log_message(self, *a):
            pass

    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), H)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--out", default=str(ROOT / "docs" / "screens"))
    ap.add_argument("--query", help="extra shot: a raw query string, saved as custom.png")
    ap.add_argument("--size", default="1440x900")
    ap.add_argument("--wait", type=int, default=5000)
    ap.add_argument("--reduced-motion", action="store_true")
    ap.add_argument("--no-webgl", action="store_true", help="check the fallback message")
    ap.add_argument("--fixture", action="store_true", help="serve a made-up live log that shows every state (test data)")
    args = ap.parse_args()
    from playwright.sync_api import sync_playwright

    if not DIST.exists():
        print("dist/ missing: run python3 tools/build_site.py first", file=sys.stderr)
        return 2
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    httpd, port = serve(args.fixture)
    base = f"http://127.0.0.1:{port}/agent-office/"
    shots = dict(SHOTS)
    if args.query is not None:
        w, h = (int(x) for x in args.size.split("x"))
        shots = {"custom": (args.query, (w, h), args.wait, [])}
    elif args.fixture:
        q = f"?mode=live&now={FIXTURE_NOW}&hour=11&still"
        shots = {"states-fixture": (q, (1440, 900), 9000, []),
                 "states-fixture-card": (q + "&agent=atlas", (1440, 900), 9000, []),
                 "states-fixture-mobile": (q, (390, 844), 9000, [])}
    elif args.only:
        shots = {k: v for k, v in SHOTS.items() if k in args.only}
    problems: list[str] = []
    flags = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
             "--enable-webgl", "--no-sandbox"]
    if args.no_webgl:
        flags = ["--disable-gpu", "--disable-webgl", "--disable-webgl2", "--disable-3d-apis", "--no-sandbox"]
    with sync_playwright() as p:
        exe = find_chrome()
        browser = p.chromium.launch(headless=True, args=flags, **({"executable_path": exe} if exe else {}))
        for name, (query, (w, h), wait, actions) in shots.items():
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 500 else 1,
                                      reduced_motion="reduce" if args.reduced_motion else "no-preference",
                                      is_mobile=w < 500, has_touch=w < 500)
            page = ctx.new_page()
            page.on("console", lambda m, n=name: problems.append(f"[{n}] console.{m.type}: {m.text}") if m.type in ("error", "warning") and "GL Driver Message" not in m.text else None)
            page.on("pageerror", lambda e, n=name: problems.append(f"[{n}] pageerror: {e}"))
            page.on("requestfailed", lambda r, n=name: problems.append(f"[{n}] request failed: {r.url}"))
            page.on("response", lambda r, n=name: problems.append(f"[{n}] HTTP {r.status}: {r.url}") if r.status >= 400 else None)
            page.goto(base + query, wait_until="load")
            page.wait_for_timeout(wait)
            if "zoom-meet" in actions:
                page.evaluate("""() => { const S = window.__office; if (!S || !S.world) return; S.userZoomed = true; S.world.setDistance(17); }""")
                page.wait_for_timeout(2500)
            f = out / f"{name}.png"
            page.screenshot(path=str(f))
            info = page.evaluate("""() => { const S = window.__office; return S ? { mode: S.mode, people: S.ds ? S.ds.people.length : 0,
                 webgl: !!S.world, calls: S.world ? S.world.renderer.info.render.calls : 0, tris: S.world ? S.world.renderer.info.render.triangles : 0 } : null }""")
            print(f"{name}: {f}  {info}")
            ctx.close()
        browser.close()
    httpd.shutdown()
    for line in problems:
        print("PROBLEM", line)
    print("console/network problems:", len(problems))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
