#!/usr/bin/env python3
"""github_activity.py - turn real, public GitHub activity into office events for the machines.

For every machine in office/roster.json (a GitHub Actions job in one of Emma's project
repositories; optional keys: workflow_match = only runs whose name or file contains this text,
workflow_exclude = list of names to skip, default: GitHub's own "pages build and deployment") this reads, through the GitHub REST API:

    GET /repos/{owner}/{repo}/actions/runs?per_page=15     workflow runs
    GET /repos/{owner}/{repo}/commits?per_page=5           latest commits on the default branch

and appends events to activity/agents/<machine-id>/<UTC-day>.jsonl:

    run queued / in progress        -> start    (state working)
    run completed, success          -> done
    run completed, failure/timeout  -> blocked  (detail: the conclusion GitHub reported)
    run completed, cancelled/other  -> done     (detail: the conclusion)
    commit                          -> note     (state resting; shows in the feed only)

Every event carries source "github", a link to the run or commit, and a stable id, so running
this twice never logs the same thing twice. Nothing is invented: if the API cannot be reached
or a repository has no runs, nothing is written for it and the script says so.

    python3 tools/github_activity.py                # write events (no git; the workflow commits)
    python3 tools/github_activity.py --dry-run      # print what would be written
    python3 tools/github_activity.py --hours 72     # how far back to look on a first run (default 48)
    python3 tools/github_activity.py --from-file tests/fixtures/github_api.json   # offline test

Auth: set GITHUB_TOKEN (the workflow's built-in token is enough: it only reads public data).
Without a token the public API still works, at 60 requests an hour.
Standard library only.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import office_log  # noqa: E402

ROOT = office_log.ROOT
API = "https://api.github.com"
FAIL = {"failure", "timed_out", "startup_failure", "action_required"}
# GitHub's own Pages deployment runs are not Emma's jobs; leave them out unless a machine asks for them.
EXCLUDE_DEFAULT = ["pages build and deployment"]


def api(path: str) -> object:
    req = urllib.request.Request(API + path, headers={
        "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "agent-office-sync"})
    tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if tok:
        req.add_header("Authorization", f"Bearer {tok}")
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch(repo: str, offline: dict | None) -> tuple[list, list, list[str]]:
    """Return (runs, commits, problems) for one repository."""
    problems: list[str] = []
    if offline is not None:
        d = offline.get(repo, {})
        return d.get("runs", []), d.get("commits", []), problems
    runs: list = []
    commits: list = []
    try:
        runs = api(f"/repos/{repo}/actions/runs?per_page=15").get("workflow_runs", [])  # type: ignore[union-attr]
    except urllib.error.HTTPError as e:
        problems.append(f"{repo}: workflow runs not readable (HTTP {e.code})")
    except Exception as e:  # network trouble: report, do not guess
        problems.append(f"{repo}: workflow runs not readable ({type(e).__name__})")
    try:
        commits = api(f"/repos/{repo}/commits?per_page=5")  # type: ignore[assignment]
    except urllib.error.HTTPError as e:
        problems.append(f"{repo}: commits not readable (HTTP {e.code})")
    except Exception as e:
        problems.append(f"{repo}: commits not readable ({type(e).__name__})")
    return runs, commits if isinstance(commits, list) else [], problems


def events_for(machine: dict, runs: list, commits: list, since: dt.datetime) -> list[dict]:
    """Translate API objects into event dicts (not yet written)."""
    mid, repo = machine["id"], machine["repo"]
    match = (machine.get("workflow_match") or "").lower()
    exclude = [x.lower() for x in machine.get("workflow_exclude", EXCLUDE_DEFAULT)]
    out: list[dict] = []
    for r in runs:
        name = r.get("name") or "workflow"
        if match and match not in name.lower() and match not in (r.get("path") or "").lower():
            continue
        if any(x in name.lower() for x in exclude):
            continue
        rid, url = r.get("id"), r.get("html_url")
        started = r.get("run_started_at") or r.get("created_at")
        task = f"{name} (GitHub Actions run)"[:120]
        if not rid or not started:
            continue
        ev = r.get("event") or "unknown trigger"
        out.append({"verb": "start", "ts": started, "task": task, "detail": f"run started ({ev})", "url": url,
                    "id": f"gh:run:{rid}:start", "run_id": f"gh-run-{rid}"})
        if r.get("status") == "completed":
            concl = r.get("conclusion") or "unknown"
            verb = "blocked" if concl in FAIL else "done"
            detail = "run succeeded" if concl == "success" else f"run ended: {concl}"
            out.append({"verb": verb, "ts": r.get("updated_at") or started, "task": task, "detail": detail, "url": url,
                        "id": f"gh:run:{rid}:end", "run_id": f"gh-run-{rid}"})
    for c in commits:
        sha = c.get("sha") or ""
        info = c.get("commit") or {}
        when = (info.get("committer") or {}).get("date") or (info.get("author") or {}).get("date")
        if not sha or not when:
            continue
        first = (info.get("message") or "").strip().splitlines()[0] if info.get("message") else ""
        out.append({"verb": "note", "ts": when, "task": f"Commit on {repo.split('/')[-1]}",
                    "detail": f"{sha[:7]}: {first}"[:200], "url": c.get("html_url"), "id": f"gh:commit:{sha}", "run_id": None})
    out = [e for e in out if office_log.parse_ts(e["ts"]) >= since]
    out.sort(key=lambda e: (e["ts"], 0 if e["verb"] == "start" else 1))
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Sync public GitHub activity into the office log (machines only).")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--hours", type=int, default=48, help="look-back window for events not yet logged")
    ap.add_argument("--from-file", help="read API responses from a JSON file instead of the network (tests)")
    args = ap.parse_args(argv)

    roster = json.loads((ROOT / "office" / "roster.json").read_text(encoding="utf-8"))
    machines = roster.get("machines", [])
    offline = json.loads(Path(args.from_file).read_text()) if args.from_file else None
    now = office_log.utcnow()
    since = now - dt.timedelta(hours=args.hours)
    written = skipped = 0
    problems: list[str] = []
    if not args.dry_run:
        office_log.init_indexes(m["id"] for m in machines)
    for m in machines:
        runs, commits, probs = fetch(m["repo"], offline)
        problems += probs
        have = office_log.load_events(m["id"])
        seen = {e.get("id") for e in have if e.get("id")}
        last_ts = have[-1]["ts"] if have else ""
        for e in events_for(m, runs, commits, since):
            if e["id"] in seen:
                continue
            ts = office_log.iso(office_log.parse_ts(e["ts"]))
            if ts < last_ts:
                # the log is append-only and in time order: an older event that was missed stays missed
                skipped += 1
                continue
            if args.dry_run:
                print(f"would log: {m['id']:<18} {ts} {e['verb']:<8} {e['task']} | {e['detail']}")
            else:
                office_log.log_event(m["id"], e["verb"], task=e["task"], detail=e["detail"], artifact_url=e["url"],
                                     run_id=e["run_id"], source="github", ts=office_log.parse_ts(ts),
                                     event_id=e["id"], git=False, quiet=True)
            last_ts = ts
            seen.add(e["id"])
            written += 1
    for p in problems:
        print(f"warning: {p}", file=sys.stderr)
    print(f"github_activity: {written} event(s) {'would be ' if args.dry_run else ''}written, "
          f"{skipped} older event(s) skipped, {len(problems)} problem(s), {len(machines)} machine(s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
