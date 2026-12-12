#!/usr/bin/env python3
"""build_site.py - assemble the static site into dist/.

    python3 tools/build_site.py            # build into dist/
    python3 tools/build_site.py --serve    # build, then serve at http://localhost:8765/agent-office/

What it does (standard library only):
  1. copies site/ to dist/
  2. writes dist/data/office.json by merging office/roster.json with each agent's
     definition file (mission, unit of work, hard rules are read from agents/<id>.md)
  3. copies schedule.json, schema/ and activity/ next to the page, so the page has a
     same-origin fallback when raw.githubusercontent.com cannot be reached
All paths in the output are relative, so it works under any sub-path (GitHub Pages).
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def _plain(md: str) -> str:
    md = re.sub(r"`([^`]*)`", r"\1", md)
    md = re.sub(r"\*\*([^*]*)\*\*", r"\1", md)
    md = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", md)
    return re.sub(r"\s+", " ", md).strip()


def parse_agent(path: Path) -> dict:
    """Pull the public summary of an agent out of its definition file."""
    out: dict = {}
    if not path.exists():
        return out
    text = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if m:
        for line in m.group(1).splitlines():
            if line.startswith("description:"):
                out["description"] = line.split(":", 1)[1].strip().strip('"')
    sec = lambda name: (re.search(rf"^## {re.escape(name)}\s*\n(.*?)(?=^## |\Z)", text, re.S | re.M) or [None, ""])[1]
    mission = sec("Mission").strip().split("\n\n")[0]
    if mission:
        out["mission"] = _plain(mission)
    unit = re.search(r"^### Unit of work:\s*(.+)$", text, re.M)
    if unit:
        out["unit"] = _plain(unit.group(1))
    rules = [_plain(x) for x in re.findall(r"^- (.+(?:\n  .+)*)", sec("Hard rules"), re.M)]
    if rules:
        out["rules"] = rules
    return out


def build_office() -> dict:
    roster = json.loads((ROOT / "office" / "roster.json").read_text(encoding="utf-8"))
    for group in ("agents", "on_call"):
        for a in roster.get(group, []):
            a.update({k: v for k, v in parse_agent(ROOT / a.get("file", f"agents/{a['id']}.md")).items() if k not in a})
    shared = ROOT / "agents" / "_shared_rules.md"
    office = {
        "built_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "repo": roster.get("repo", "EmmaZhao422/agent-office"),
        "live": {"raw_base": f"https://raw.githubusercontent.com/{roster.get('repo', 'EmmaZhao422/agent-office')}/main/",
                 "poll_seconds": 60},
        "agents": roster.get("agents", []),
        "on_call": roster.get("on_call", []),
        "machines": roster.get("machines", []),
        "guest": roster.get("guest", {}),
        "shared_rules_file": "agents/_shared_rules.md" if shared.exists() else None,
    }
    return office


def build() -> Path:
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT / "site", DIST)
    (DIST / "data").mkdir(exist_ok=True)
    (DIST / "data" / "office.json").write_text(json.dumps(build_office(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    shutil.copy(ROOT / "schedule.json", DIST / "schedule.json")
    shutil.copytree(ROOT / "schema", DIST / "schema")
    act = ROOT / "activity"
    if act.exists():
        shutil.copytree(act, DIST / "activity", ignore=shutil.ignore_patterns("_*"))
    (DIST / "activity" / "agents").mkdir(parents=True, exist_ok=True)
    # an empty index for everyone on the roster who has not logged yet, so the page's fallback never 404s
    roster = json.loads((ROOT / "office" / "roster.json").read_text(encoding="utf-8"))
    for a in roster.get("agents", []) + roster.get("machines", []):
        idx = DIST / "activity" / "agents" / a["id"] / "index.json"
        if not idx.exists():
            idx.parent.mkdir(parents=True, exist_ok=True)
            idx.write_text(json.dumps({"agent": a["id"], "days": {}}) + "\n")
    # derived status for the published copy (the live log itself is read from raw.githubusercontent.com)
    sys.path.insert(0, str(ROOT / "tools"))
    import office_log  # noqa: E402
    now = office_log.utcnow()
    evs = office_log.load_events(since=now - dt.timedelta(days=2))
    ids = [a["id"] for a in roster.get("agents", []) + roster.get("machines", [])]
    (DIST / "activity" / "derived").mkdir(parents=True, exist_ok=True)
    (DIST / "activity" / "derived" / "status.json").write_text(json.dumps({
        "generated_at": office_log.iso(now), "note": "Derived. Do not edit by hand.",
        "shifts_last_24h": office_log.shifts_last_24h(evs, now),
        "agents": office_log.derive_status(evs, now, ids)}, indent=1) + "\n")
    (DIST / ".nojekyll").write_text("")
    n = sum(1 for _ in DIST.rglob("*") if _.is_file())
    print(f"built dist/ ({n} files)")
    return DIST


def serve(port: int) -> None:
    """Serve dist/ under /agent-office/, the same sub-path GitHub Pages uses."""
    import http.server
    import socketserver
    import tempfile

    tmp = Path(tempfile.mkdtemp(prefix="agent-office-www-"))
    (tmp / "agent-office").symlink_to(DIST, target_is_directory=True)

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(tmp), **k)

        def log_message(self, *a):  # quiet
            pass

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", port), H) as httpd:
        print(f"serving http://localhost:{port}/agent-office/  (Ctrl-C to stop)")
        httpd.serve_forever()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--serve", action="store_true")
    ap.add_argument("--port", type=int, default=8765)
    args = ap.parse_args()
    build()
    if args.serve:
        try:
            serve(args.port)
        except KeyboardInterrupt:
            sys.exit(0)
