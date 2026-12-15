#!/usr/bin/env python3
"""ingest_pasted_log.py - put a shift's log into the repository when the AI that ran it could not push.

Some assistants (ChatGPT, a chat window without a shell, a session without push access) can do a
shift but cannot run tools/office_log.py. They end the shift by printing their events as JSONL,
one object per line, in the format of schema/event.schema.json. This tool checks such a block and
appends it to the real log through office_log.log_event(), with `source` set to "pasted".

    python3 tools/ingest_pasted_log.py shift.jsonl            # check, append, commit, push
    pbpaste | python3 tools/ingest_pasted_log.py -            # the same, from the clipboard / stdin
    python3 tools/ingest_pasted_log.py --dry-run shift.jsonl  # check only; writes nothing
    python3 tools/ingest_pasted_log.py --inbox --changed-from <sha> --changed-to <sha>
                                                              # what .github/workflows/ingest-inbox.yml runs

A file is accepted whole or refused whole. It is refused when any line breaks a rule below.

Rules for a pasted block
  * Lines are JSON objects. Blank lines and Markdown code-fence lines (```) are skipped; anything
    else (prose, a broken line) refuses the file.
  * Every event has ts, agent, event, state, task and run_id. `event` is start, step, say, done or
    blocked, and `state` is the state that verb always has. `say` names a `talking_to`.
  * `agent` and `talking_to` are agents in office/roster.json. Machines cannot be pasted.
  * `ts` is UTC ("2026-12-15T14:07:10Z"), not in the future, at most --max-age-days old, in
    ascending order, and not earlier than the last line already in that agent's file for that day
    (files are append-only and in time order).
  * An AI with no clock writes "ts":"UNKNOWN" on every line. Such a block is stamped with the time
    of ingest, one second apart, and its ids start with "pasted-ingest-time:" so that a reader can
    tell. Mixing known and unknown times in one file refuses it.
  * `source` is always written as "pasted", whatever the block said. An `id` in the block is replaced.
  * The privacy guard of office_log.py (_clean, _clean_url) is applied to task, detail and
    artifact_url exactly as for a live shift: trimming, redaction, private links dropped.
  * A line that is already in the log (same agent, time, verb, run and detail) is skipped, so
    ingesting the same block twice is harmless.

Standard library only. Exit status: 0 = everything accepted (or nothing to do), 1 = something refused,
2 = bad command line.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import office_log as ol  # noqa: E402

PASTE_VERBS = ("start", "step", "say", "done", "blocked")
REQUIRED = ("ts", "agent", "event", "state", "task", "run_id")
MAX_BYTES = 256 * 1024
MAX_EVENTS = 200
FUTURE_SLACK = dt.timedelta(minutes=10)
UNKNOWN_TS = "UNKNOWN"
INBOX_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.(jsonl|txt|md)$")
INBOX_SKIP = {"README.md"}


def inbox_dir() -> Path:
    return ol.ACTIVITY / "inbox"


def roster_agents() -> set[str]:
    """Ids that may be pasted: shift and on-call agents, never machines."""
    try:
        r = json.loads((ol.ROOT / "office" / "roster.json").read_text(encoding="utf-8"))
    except Exception:
        return set()
    ids = {a["id"] for a in r.get("agents", [])}
    ids |= {a["id"] for a in r.get("on_call", [])}
    return ids - {m["id"] for m in r.get("machines", [])}


def _event_id(ev: dict[str, Any], stamped: bool, n: int) -> str:
    if stamped:  # the time is the ingest time, so it cannot be part of the identity
        key = "|".join([ev["agent"], ev["event"], str(ev.get("run_id")), str(ev.get("detail")), str(n)])
        return "pasted-ingest-time:" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:16]
    key = "|".join([ev["agent"], ev["ts"], ev["event"], str(ev.get("run_id")), str(ev.get("detail"))])
    return "pasted:" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:16]


def parse_block(text: str) -> tuple[list[dict[str, Any]], list[str]]:
    """Split a pasted block into JSON objects. Returns (objects, errors)."""
    objs: list[dict[str, Any]] = []
    errs: list[str] = []
    if len(text.encode("utf-8")) > MAX_BYTES:
        return [], [f"file is larger than {MAX_BYTES // 1024} KB"]
    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.strip().lstrip("﻿")
        if not line or line.startswith("```"):
            continue
        try:
            o = json.loads(line)
        except json.JSONDecodeError:
            errs.append(f"line {n}: not a JSON object (only event lines, blank lines and ``` fences are allowed)")
            continue
        if not isinstance(o, dict):
            errs.append(f"line {n}: not a JSON object")
            continue
        o["_line"] = n
        objs.append(o)
    if not objs and not errs:
        errs.append("no event lines found")
    if len(objs) > MAX_EVENTS:
        errs.append(f"more than {MAX_EVENTS} events in one file")
    return objs, errs


def check_block(text: str, now: dt.datetime | None = None, max_age_days: int = 30,
                ) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    """Validate a pasted block without writing anything.

    Returns (events ready for log_event, errors, notes). Events are returned only when errors is empty.
    Each returned event carries the private keys _ts (datetime) and _dup (already in the log).
    """
    now = now or ol.utcnow()
    objs, errs = parse_block(text)
    notes: list[str] = []
    if errs:
        return [], errs, notes
    allowed_agents = roster_agents()
    unknown = [o.get("ts") == UNKNOWN_TS for o in objs]
    stamped = all(unknown)
    if any(unknown) and not stamped:
        return [], [f'some lines have "ts":"{UNKNOWN_TS}" and some have a time; a block must be all one or all the other'], notes
    if stamped:
        notes.append("the block carries no times; lines are stamped with the time of ingest")

    out: list[dict[str, Any]] = []
    for i, o in enumerate(objs):
        n = o.pop("_line")
        where = f"line {n}"
        miss = [k for k in REQUIRED if o.get(k) in (None, "")]
        if miss:
            errs.append(f"{where}: missing {', '.join(miss)}")
            continue
        if o["event"] not in PASTE_VERBS:
            errs.append(f"{where}: event must be one of {', '.join(PASTE_VERBS)}")
            continue
        if o["state"] != ol.VERB_STATE[o["event"]]:
            errs.append(f"{where}: event '{o['event']}' always has state '{ol.VERB_STATE[o['event']]}', not '{o['state']}'")
        if not isinstance(o["agent"], str) or o["agent"] not in allowed_agents:
            errs.append(f"{where}: agent '{o['agent']}' is not an agent in office/roster.json")
            continue
        to = o.get("talking_to")
        if o["event"] == "say" and not to:
            errs.append(f"{where}: say needs talking_to")
        if to is not None and to not in allowed_agents:
            errs.append(f"{where}: talking_to '{to}' is not an agent in office/roster.json")
        if o["event"] == "blocked" and not o.get("detail"):
            errs.append(f"{where}: blocked needs a detail with the reason")
        for k in ("task", "detail", "run_id", "artifact_url"):
            if o.get(k) is not None and not isinstance(o[k], str):
                errs.append(f"{where}: {k} must be text")
        if errs and errs[-1].startswith(where):
            continue
        ev = {"agent": o["agent"], "event": o["event"], "state": o["state"], "task": o["task"],
              "detail": o.get("detail"), "talking_to": to, "artifact_url": o.get("artifact_url"),
              "run_id": o["run_id"], "source": "pasted"}
        extra = sorted(set(o) - set(ev) - {"ts", "id", "source"})
        if extra:
            errs.append(f"{where}: unknown field(s) {', '.join(extra)}")
            continue
        if o.get("source") not in (None, "pasted"):
            notes.append(f"{where}: source '{o.get('source')}' rewritten as 'pasted'")
        # the same privacy guard a live shift goes through
        ev["task"], n1 = ol._clean(ev["task"], ol.TASK_MAX)
        ev["detail"], n2 = ol._clean(ev["detail"], ol.DETAIL_MAX)
        ev["artifact_url"], n3 = ol._clean_url(ev["artifact_url"])
        notes += [f"{where}: {x}" for x in n1 + n2 + n3]
        if not ev["task"]:
            errs.append(f"{where}: task is empty")
            continue
        if stamped:
            ts = now - dt.timedelta(seconds=len(objs) - 1 - i)
        else:
            try:
                if not isinstance(o["ts"], str) or not re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$", o["ts"]):
                    raise ValueError
                ts = ol.parse_ts(o["ts"])
            except Exception:
                errs.append(f'{where}: ts must look like 2026-12-15T14:07:10Z (UTC), or be "{UNKNOWN_TS}" on every line')
                continue
            if ts > now + FUTURE_SLACK:
                errs.append(f"{where}: ts {o['ts']} is in the future")
            if ts < now - dt.timedelta(days=max_age_days):
                errs.append(f"{where}: ts {o['ts']} is more than {max_age_days} days old")
        ev["ts"] = ol.iso(ts)
        ev["_ts"] = ts
        ev["id"] = _event_id(ev, stamped, i)
        problems = ol.validate_event({k: v for k, v in ev.items() if not k.startswith("_")})
        if problems:
            errs.append(f"{where}: " + "; ".join(problems))
            continue
        out.append(ev)
    if errs:
        return [], errs, notes

    # order inside the block, per agent
    last: dict[str, str] = {}
    for ev in out:
        if ev["ts"] < last.get(ev["agent"], ""):
            errs.append(f"{ev['agent']}: times go backwards inside the block ({ev['ts']})")
        last[ev["agent"]] = ev["ts"]
    # against what is already in the log: duplicates are skipped, older-than-the-file is refused
    seen: dict[str, set[str]] = {}
    tail: dict[tuple[str, str], str] = {}
    for ev in out:
        a = ev["agent"]
        if a not in seen:
            seen[a] = {e["id"] for e in ol.load_events(a) if e.get("id")}
        ev["_dup"] = ev["id"] in seen[a]
        if ev["_dup"]:
            continue
        day = ev["ts"][:10]
        if (a, day) not in tail:
            rows = ol.read_jsonl(ol.day_file(a, day))
            tail[(a, day)] = rows[-1]["ts"] if rows else ""
        if ev["ts"] < tail[(a, day)]:
            errs.append(f"{a}: {ev['ts']} is earlier than the last line already in {a}/{day}.jsonl "
                        f"({tail[(a, day)]}); the file is append-only and in time order")
    # one shift ends once
    ends: dict[str, int] = {}
    starts: set[str] = set()
    for ev in out:
        if ev["event"] in ("done", "blocked"):
            ends[ev["run_id"]] = ends.get(ev["run_id"], 0) + 1
        if ev["event"] == "start":
            starts.add(ev["run_id"])
    for run, k in ends.items():
        if k > 1:
            errs.append(f"run {run}: {k} endings; a shift ends with exactly one done or blocked")
    for run in sorted({ev["run_id"] for ev in out if ev["event"] != "say"} - starts):
        notes.append(f"run {run}: no start event in this block")
    if errs:
        return [], errs, notes
    return out, [], notes


def write_events(events: list[dict[str, Any]]) -> tuple[int, int, list[Path]]:
    """Append checked events through office_log.log_event. Returns (written, duplicates, paths touched)."""
    written = dups = 0
    paths: list[Path] = []
    for ev in events:
        if ev.get("_dup"):
            dups += 1
            continue
        ol.log_event(ev["agent"], ev["event"], task=ev["task"], detail=ev["detail"], talking_to=ev["talking_to"],
                     artifact_url=ev["artifact_url"], run_id=ev["run_id"], source="pasted", ts=ev["_ts"],
                     event_id=ev["id"], git=False, quiet=True)
        written += 1
        for p in (ol.day_file(ev["agent"], ev["ts"][:10]), ol.AGENTS_DIR / ev["agent"] / "index.json"):
            if p not in paths:
                paths.append(p)
    return written, dups, paths


def _summary(events: list[dict[str, Any]]) -> str:
    per: dict[str, int] = {}
    for ev in events:
        if not ev.get("_dup"):
            per[ev["agent"]] = per.get(ev["agent"], 0) + 1
    return ", ".join(f"{a} {n}" for a, n in sorted(per.items())) or "nothing new"


def ingest_text(text: str, label: str, *, dry_run: bool = False, max_age_days: int = 30,
                now: dt.datetime | None = None) -> tuple[bool, list[Path], str]:
    """Check and (unless dry_run) append one block. Returns (accepted, paths touched, one-line result)."""
    events, errs, notes = check_block(text, now=now, max_age_days=max_age_days)
    for x in notes:
        print(f"note: {label}: {x}")
    if errs:
        for e in errs:
            print(f"refused: {label}: {e}")
        return False, [], "; ".join(errs)
    if dry_run:
        new = sum(1 for e in events if not e.get("_dup"))
        return True, [], f"would append {new} event(s) ({_summary(events)}), {len(events) - new} already logged"
    written, dups, paths = write_events(events)
    return True, paths, f"appended {written} event(s) ({_summary(events)}), {dups} already logged"


# --------------------------------------------------------------------------- inbox mode (the workflow)

def _git(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["git", "-C", str(ol.ROOT), *args], capture_output=True, text=True)


def changed_inbox_files(before: str | None, after: str | None) -> list[Path]:
    """Top-level files in activity/inbox/ added or changed between two commits (all of them if no range)."""
    d = inbox_dir()
    if not d.exists():
        return []
    names: list[str]
    sha = re.compile(r"^[0-9a-f]{7,40}$")
    if before and after and sha.match(before) and sha.match(after) and set(before) != {"0"} \
            and _git("cat-file", "-e", f"{before}^{{commit}}").returncode == 0:
        r = _git("diff", "--name-only", "--diff-filter=AM", "-z", before, after, "--", "activity/inbox")
        names = [x for x in r.stdout.split("\0") if x]
    elif after and sha.match(after):
        r = _git("show", "--name-only", "--diff-filter=AM", "-z", "--format=", after, "--", "activity/inbox")
        names = [x for x in r.stdout.split("\0") if x]
    else:
        names = [f"activity/inbox/{p.name}" for p in sorted(d.iterdir())]
    out: list[Path] = []
    for name in names:
        p = ol.ROOT / name
        if p.parent.resolve() != d.resolve():        # rejected/ and anything nested is never re-read
            continue
        if p.name in INBOX_SKIP or not INBOX_NAME_RE.match(p.name):
            if p.name not in INBOX_SKIP:
                print(f"ignored: {p.name}: file name must be letters, digits, dot, dash, underscore and end in .jsonl, .txt or .md")
            continue
        if p.is_symlink() or not p.is_file():
            continue
        out.append(p)
    return out


def run_inbox(before: str | None, after: str | None, *, max_age_days: int, push: bool,
              summary_path: str | None = None) -> int:
    files = changed_inbox_files(before, after)
    lines: list[str] = ["## Pasted shift logs", ""]
    if not files:
        print("inbox: nothing to ingest")
        lines.append("Nothing to ingest in this push.")
        _write_summary(summary_path, lines)
        return 0
    stamp = ol.utcnow().strftime("%Y%m%dT%H%M%SZ")
    touched: list[Path] = []
    refused = 0
    for f in files:
        try:
            text = f.read_text(encoding="utf-8")
            ok, paths, result = ingest_text(text, f.name, max_age_days=max_age_days)
        except UnicodeDecodeError:
            ok, paths, result = False, [], "not UTF-8 text"
            print(f"refused: {f.name}: {result}")
        if ok:
            f.unlink()                                # its lines now live in activity/agents/<agent>/
            touched += paths + [f]
            print(f"accepted: {f.name}: {result}")
            lines.append(f"- accepted `{f.name}`: {result}")
        else:
            refused += 1
            rej = inbox_dir() / "rejected"
            rej.mkdir(exist_ok=True)
            dest = rej / f"{stamp}-{f.name}"
            f.rename(dest)
            why = rej / f"{stamp}-{f.name}.reason.txt"
            why.write_text("Refused by tools/ingest_pasted_log.py. Nothing from this file was added to the log.\n\n"
                           + "\n".join(f"- {x}" for x in result.split("; ")) + "\n", encoding="utf-8")
            touched += [f, dest, why]
            lines.append(f"- refused `{f.name}`: {result}")
    msg = f"office(pasted): {len(files) - refused} file(s) ingested, {refused} refused"
    if not os.environ.get("OFFICE_LOG_NO_GIT"):
        ol.git_sync(touched, msg, push=push)
    _write_summary(summary_path, lines)
    return 1 if refused else 0


def _write_summary(path: str | None, lines: list[str]) -> None:
    if path:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")


# --------------------------------------------------------------------------- CLI

def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="ingest_pasted_log.py",
                                 description="Validate a pasted JSONL shift log and append it to the activity log (source: pasted).")
    ap.add_argument("files", nargs="*", help="files holding the pasted block; '-' reads standard input")
    ap.add_argument("--dry-run", action="store_true", help="check only; write nothing")
    ap.add_argument("--max-age-days", type=int, default=30, help="refuse events older than this (default 30)")
    ap.add_argument("--no-git", action="store_true", help="append only; do not commit or push")
    ap.add_argument("--no-push", action="store_true", help="commit locally; do not push")
    ap.add_argument("--inbox", action="store_true", help="process files in activity/inbox/ (used by the workflow)")
    ap.add_argument("--changed-from", help="with --inbox: only files added or changed after this commit")
    ap.add_argument("--changed-to", help="with --inbox: ...up to this commit")
    ap.add_argument("--summary", help="with --inbox: append a Markdown summary to this file")
    args = ap.parse_args(argv)
    if args.no_git:
        os.environ["OFFICE_LOG_NO_GIT"] = "1"

    if args.inbox:
        if args.files:
            ap.error("--inbox takes no file arguments")
        return run_inbox(args.changed_from, args.changed_to, max_age_days=args.max_age_days,
                         push=not args.no_push, summary_path=args.summary)
    if not args.files:
        ap.error("give at least one file, or '-' for standard input")

    touched: list[Path] = []
    bad = 0
    for name in args.files:
        if name == "-":
            text, label = sys.stdin.read(), "stdin"
        else:
            p = Path(name)
            if not p.is_file():
                print(f"refused: {name}: no such file")
                bad += 1
                continue
            text, label = p.read_text(encoding="utf-8", errors="replace"), p.name
        ok, paths, result = ingest_text(text, label, dry_run=args.dry_run, max_age_days=args.max_age_days)
        if ok:
            print(f"{'ok' if args.dry_run else 'accepted'}: {label}: {result}")
            touched += [p for p in paths if p not in touched]
        else:
            bad += 1
    if touched and not args.dry_run and not os.environ.get("OFFICE_LOG_NO_GIT"):
        agents = sorted({p.parent.name for p in touched})
        ol.git_sync(touched, f"office(pasted): shift log ingested for {', '.join(agents)}",
                    push=not args.no_push and not os.environ.get("OFFICE_LOG_NO_PUSH"))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
