#!/usr/bin/env python3
"""office_log.py - the Agent Office activity log.

Every agent writes its own append-only file, one per UTC day:

    activity/agents/<agent>/<YYYY-MM-DD>.jsonl      (events, one JSON object per line)
    activity/agents/<agent>/index.json              (which days exist; written by the same agent)

Because no two agents ever write the same file, parallel shifts cannot conflict.
After appending, the tool commits only those two files and pushes with
`git pull --rebase` + retry (jittered, up to 5 tries).

CLI (standard library only, Python 3.9+):

    python3 tools/office_log.py start   --agent scout --task "Verify 12 application rows"
    python3 tools/office_log.py step    --agent scout --detail "4 of 12 rows checked"
    python3 tools/office_log.py say     --agent scout --to librarian --detail "3 deadlines fall within 7 days"
    python3 tools/office_log.py done    --agent scout --detail "12 rows: 9 open, 2 closed, 1 unverifiable"
    python3 tools/office_log.py blocked --agent scout --detail "Notion connector not available in this session"

    python3 tools/office_log.py commit  --agent chief --message "report: daily" reports/daily/2026-12-12.md
    python3 tools/office_log.py issue   --agent chief --title "[office] scout: blocked twice" --body-file /tmp/body.md

    python3 tools/office_log.py inbox   --agent librarian        # notes other agents addressed to you
    python3 tools/office_log.py tail    [--agent scout] [-n 20]
    python3 tools/office_log.py status  [--write]                # derive current state per agent
    python3 tools/office_log.py rebuild                          # write activity/derived/* (sync workflow)
    python3 tools/office_log.py validate                         # check every log line against the schema

Environment:
    OFFICE_AGENT          default for --agent
    OFFICE_RUN_ID         force a run id (otherwise taken from the agent's open `start`)
    OFFICE_LOG_NO_GIT=1   append only; no commit, no push (same as --no-git)
    OFFICE_LOG_NO_PUSH=1  commit locally, do not push (same as --no-push)
    OFFICE_BRANCH         branch to rebase onto and push to (default: main)
    OFFICE_ROOT           repo root (default: parent of this file's folder)

Importable:
    from office_log import log_event, load_events, derive_status

THE LOG IS PUBLIC. `task` and `detail` must be generic: counts and plain
descriptions only. Never names of people, contact details, application answers,
or Notion page contents. The tool trims detail to 200 characters, redacts
e-mail addresses and phone-like numbers, and drops private (Notion / Google
Docs / mail) links from artifact_url, but it cannot judge meaning. You must.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import random
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(os.environ.get("OFFICE_ROOT") or Path(__file__).resolve().parent.parent)
ACTIVITY = ROOT / "activity"
AGENTS_DIR = ACTIVITY / "agents"
DERIVED = ACTIVITY / "derived"
SCHEMA_EVENT = ROOT / "schema" / "event.schema.json"

STATES = ("working", "resting", "chatting", "blocked", "done")
VERB_STATE = {"start": "working", "step": "working", "say": "chatting", "done": "done", "blocked": "blocked",
              "note": "resting"}   # note: something worth showing in the feed that does not change what the agent is doing
SOURCES = ("shift", "hook", "github", "manual", "reconstructed", "pasted")
AGENT_RE = re.compile(r"^[a-z][a-z0-9-]{1,31}$")
DETAIL_MAX = 200
TASK_MAX = 120

# Derivation windows (the browser uses the same numbers; see site/js/derive.js).
WORKING_WINDOW_MIN = 45     # a start/step keeps an agent "working" this long without a done
CHAT_WINDOW_MIN = 4         # a say keeps an agent "chatting" this long
DONE_WINDOW_MIN = 2         # the little celebration
BLOCKED_WINDOW_MIN = 45     # paces with a red "!" this long, then rests (flag stays on the roster)

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?<![\w/.-])\+?\d[\d\s().-]{8,}\d(?![\w/-])")
DATE_RE = re.compile(r"^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})(?:[ T]\d{1,2}(?::?\d{2})?(?::?\d{2})?)?$")
PRIVATE_HOSTS = ("notion.so", "notion.site", "notion.com", "docs.google.com", "drive.google.com",
                 "mail.google.com", "outlook.", "linkedin.com/in/", "linkedin.com/messaging")


# --------------------------------------------------------------------------- time helpers

def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0)


def iso(t: dt.datetime) -> str:
    return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_ts(s: str) -> dt.datetime:
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(dt.timezone.utc)


# --------------------------------------------------------------------------- sanitising

def _clean(text: str | None, limit: int) -> tuple[str | None, list[str]]:
    """Trim, collapse whitespace, redact obvious personal identifiers."""
    notes: list[str] = []
    if text is None:
        return None, notes
    text = re.sub(r"\s+", " ", str(text)).strip()
    if EMAIL_RE.search(text):
        text = EMAIL_RE.sub("[redacted]", text)
        notes.append("an e-mail address was redacted")
    def _phone_sub(m):
        token = m.group(0)
        # Dates and timestamps are not phone numbers: 2026-12-12, 2026-12-12 21:05, 2026/12/12, 12/12/2026.
        if DATE_RE.match(token.strip()):
            return token
        digits = sum(ch.isdigit() for ch in token)
        if digits < 10 or digits > 15:
            return token
        _phone_sub.hit = True
        return "[redacted]"
    _phone_sub.hit = False
    text = PHONE_RE.sub(_phone_sub, text)
    if _phone_sub.hit:
        notes.append("a phone-like number was redacted")
    if len(text) > limit:
        text = text[: limit - 1].rstrip() + "…"
        notes.append(f"text was trimmed to {limit} characters")
    return (text or None), notes


def _clean_url(url: str | None) -> tuple[str | None, list[str]]:
    if not url:
        return None, []
    url = url.strip()
    if not re.match(r"^https://", url):
        return None, ["artifact_url dropped: only https:// links are logged"]
    low = url.lower()
    if any(h in low for h in PRIVATE_HOSTS):
        return None, ["artifact_url dropped: private workspace links do not belong in the public log"]
    if "?" in url and re.search(r"(token|key|sig|secret|auth)=", low):
        return None, ["artifact_url dropped: it looks like it carries a credential"]
    return url, []


# --------------------------------------------------------------------------- validation

def validate_event(ev: dict[str, Any]) -> list[str]:
    """Return a list of problems (empty = valid). Mirrors schema/event.schema.json."""
    errs: list[str] = []
    for k in ("ts", "agent", "state", "task"):
        if k not in ev:
            errs.append(f"missing required field '{k}'")
    if errs:
        return errs
    try:
        if not isinstance(ev["ts"], str) or not ev["ts"].endswith("Z"):
            raise ValueError
        parse_ts(ev["ts"])
    except Exception:
        errs.append("ts must be a UTC ISO-8601 timestamp ending in Z")
    if not isinstance(ev["agent"], str) or not AGENT_RE.match(ev["agent"]):
        errs.append("agent must match ^[a-z][a-z0-9-]{1,31}$")
    if ev["state"] not in STATES:
        errs.append(f"state must be one of {STATES}")
    if not isinstance(ev["task"], str) or not ev["task"] or len(ev["task"]) > TASK_MAX:
        errs.append(f"task must be a non-empty string of at most {TASK_MAX} characters")
    d = ev.get("detail")
    if d is not None and (not isinstance(d, str) or len(d) > DETAIL_MAX):
        errs.append(f"detail must be a string of at most {DETAIL_MAX} characters")
    t = ev.get("talking_to")
    if t is not None and (not isinstance(t, str) or not AGENT_RE.match(t)):
        errs.append("talking_to must be an agent id or null")
    u = ev.get("artifact_url")
    if u is not None and (not isinstance(u, str) or not u.startswith("https://")):
        errs.append("artifact_url must be an https:// URL or null")
    if "event" in ev and ev["event"] not in VERB_STATE:
        errs.append("event must be one of start, step, say, done, blocked, note")
    if "source" in ev and ev["source"] not in SOURCES:
        errs.append(f"source must be one of {SOURCES}")
    r = ev.get("run_id")
    if r is not None and (not isinstance(r, str) or len(r) > 80):
        errs.append("run_id must be a string of at most 80 characters or null")
    allowed = {"ts", "agent", "state", "task", "detail", "talking_to", "artifact_url", "run_id", "event", "source", "id"}
    for k in ev:
        if k not in allowed:
            errs.append(f"unknown field '{k}'")
    if errs:
        return errs
    try:  # optional second opinion from the real JSON Schema, when jsonschema is installed
        import jsonschema  # type: ignore
        schema = json.loads(SCHEMA_EVENT.read_text())
        v = jsonschema.Draft202012Validator(schema)
        errs.extend(e.message for e in v.iter_errors(ev))
    except ImportError:
        pass
    except FileNotFoundError:
        pass
    return errs


# --------------------------------------------------------------------------- reading

def day_file(agent: str, day: str) -> Path:
    return AGENTS_DIR / agent / f"{day}.jsonl"


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    if not path.exists():
        return out
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except json.JSONDecodeError as e:
            print(f"warning: {path}:{n}: not JSON ({e})", file=sys.stderr)
    return out


def list_agents() -> list[str]:
    if not AGENTS_DIR.exists():
        return []
    return sorted(p.name for p in AGENTS_DIR.iterdir() if p.is_dir())


def load_events(agent: str | None = None, since: dt.datetime | None = None,
                until: dt.datetime | None = None) -> list[dict[str, Any]]:
    """All events (optionally one agent / a time window), sorted by ts."""
    evs: list[dict[str, Any]] = []
    for a in ([agent] if agent else list_agents()):
        d = AGENTS_DIR / a
        if not d.exists():
            continue
        for f in sorted(d.glob("*.jsonl")):
            day = f.stem
            if since and day < (since - dt.timedelta(days=1)).strftime("%Y-%m-%d"):
                continue
            evs.extend(read_jsonl(f))
    if since:
        evs = [e for e in evs if parse_ts(e["ts"]) >= since]
    if until:
        evs = [e for e in evs if parse_ts(e["ts"]) <= until]
    evs.sort(key=lambda e: e["ts"])
    return evs


def open_run(agent: str, now: dt.datetime) -> dict[str, Any] | None:
    """The agent's most recent `start` that has no later done/blocked (looks back two days)."""
    evs = load_events(agent, since=now - dt.timedelta(days=2))
    for e in reversed(evs):
        if e.get("event") in ("done", "blocked"):
            return None
        if e.get("event") == "start":
            return e
    return None


# --------------------------------------------------------------------------- writing

def _write_index(agent: str) -> Path:
    d = AGENTS_DIR / agent
    days: dict[str, Any] = {}
    for f in sorted(d.glob("*.jsonl")):
        rows = read_jsonl(f)
        if rows:
            days[f.stem] = {"count": len(rows), "last_ts": rows[-1]["ts"]}
    idx = {"agent": agent, "days": days}
    p = d / "index.json"
    p.write_text(json.dumps(idx, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    return p


def log_event(agent: str, verb: str, *, task: str | None = None, detail: str | None = None,
              talking_to: str | None = None, artifact_url: str | None = None,
              run_id: str | None = None, source: str = "shift", ts: dt.datetime | None = None,
              event_id: str | None = None, git: bool = True, push: bool = True,
              quiet: bool = False) -> dict[str, Any]:
    """Append one event to the agent's day file and (optionally) commit + push it.

    verb: start | step | say | done | blocked
    Returns the event that was written. Raises ValueError on invalid input.
    """
    if verb not in VERB_STATE:
        raise ValueError(f"unknown verb '{verb}' (use start, step, say, done, blocked, note)")
    if not AGENT_RE.match(agent or ""):
        raise ValueError("agent id must be lowercase letters, digits, hyphens (2-32 chars)")
    now = ts or utcnow()
    notes: list[str] = []

    current = open_run(agent, now)
    if verb == "start":
        run_id = run_id or os.environ.get("OFFICE_RUN_ID") or f"{agent}-{now.strftime('%Y%m%dT%H%M%SZ')}-{random.randrange(16**4):04x}"
        if not task:
            raise ValueError("start needs --task")
    else:
        run_id = run_id or os.environ.get("OFFICE_RUN_ID") or (current or {}).get("run_id")
        task = task or (current or {}).get("task")
        if not task:
            task = "Unscheduled note" if verb == "say" else "Shift"
            notes.append("no open `start` found for this agent; logged without a run")
    if verb == "say" and not talking_to:
        raise ValueError("say needs --to <agent>")
    if verb == "blocked" and not detail:
        raise ValueError("blocked needs --detail with the reason")

    task, n1 = _clean(task, TASK_MAX)
    detail, n2 = _clean(detail, DETAIL_MAX)
    artifact_url, n3 = _clean_url(artifact_url)
    notes += n1 + n2 + n3

    ev: dict[str, Any] = {
        "ts": iso(now), "agent": agent, "event": verb, "state": VERB_STATE[verb],
        "task": task, "detail": detail, "talking_to": talking_to, "artifact_url": artifact_url,
        "run_id": run_id, "source": source,
    }
    if event_id:
        ev["id"] = event_id
    errs = validate_event(ev)
    if errs:
        raise ValueError("invalid event: " + "; ".join(errs))

    f = day_file(agent, now.strftime("%Y-%m-%d"))
    f.parent.mkdir(parents=True, exist_ok=True)
    if event_id and any(e.get("id") == event_id for e in load_events(agent, since=now - dt.timedelta(days=3))):
        if not quiet:
            print(f"skip: event {event_id} already logged")
        return ev
    with f.open("a", encoding="utf-8") as fh:  # append-only: never rewrite earlier lines
        fh.write(json.dumps(ev, ensure_ascii=False, separators=(",", ":")) + "\n")
    idx = _write_index(agent)

    if not quiet:
        print(f"logged: {agent} {verb} [{ev['state']}] {task}" + (f" - {detail}" if detail else ""))
        for n in notes:
            print(f"note: {n}")
    if git and not os.environ.get("OFFICE_LOG_NO_GIT"):
        msg = f"office({agent}): {verb} - {(task or '')[:60]}"
        git_sync([f, idx], msg, push=push and not os.environ.get("OFFICE_LOG_NO_PUSH"), quiet=quiet)
    return ev


# --------------------------------------------------------------------------- git

def _git(*args: str, check: bool = False) -> subprocess.CompletedProcess:
    return subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True, check=check)


def git_sync(paths: Iterable[Path], message: str, *, push: bool = True, quiet: bool = False,
             tries: int = 5) -> str:
    """Commit only `paths`, then pull --rebase and push with jittered retry.

    Returns one of: "no-git", "nothing", "committed", "pushed", "push-failed".
    A failed push is not fatal: the commit stays local and the next call pushes it.
    """
    def say(msg: str) -> None:
        if not quiet:
            print(msg)

    if _git("rev-parse", "--is-inside-work-tree").returncode != 0:
        say("git: not a repository - event written to disk only")
        return "no-git"
    rel = [str(Path(p).resolve().relative_to(ROOT.resolve())) for p in paths]
    ident: list[str] = []
    if not _git("config", "user.name").stdout.strip():
        ident += ["-c", "user.name=agent-office"]
    if not _git("config", "user.email").stdout.strip():
        ident += ["-c", "user.email=agent-office@users.noreply.github.com"]
    _git("add", "--", *rel)
    c = subprocess.run(["git", "-C", str(ROOT), *ident, "commit", "-q", "-m", message, "--", *rel],
                       capture_output=True, text=True)
    result = "committed" if c.returncode == 0 else "nothing"
    if not push:
        say(f"git: {result} (push skipped)")
        return result
    if _git("remote", "get-url", "origin").returncode != 0:
        say(f"git: {result} locally (no 'origin' remote configured)")
        return result
    # Proven path for unattended sessions (shallow clone via add_repo): rebase onto the remote
    # branch, then push HEAD to it. OFFICE_BRANCH overrides the target (default: main).
    branch = os.environ.get("OFFICE_BRANCH") or "main"
    last = ""
    for attempt in range(1, tries + 1):
        p = subprocess.run(["git", "-C", str(ROOT), *ident, "pull", "-q", "--rebase", "--autostash", "origin", branch],
                           capture_output=True, text=True)
        if p.returncode != 0:
            last = (p.stderr or p.stdout).strip().splitlines()[-1:] or [""]
            last = last[0]
            _git("rebase", "--abort")
        else:
            q = _git("-c", "push.negotiate=true", "push", "-q", "origin", f"HEAD:{branch}")
            if q.returncode == 0:
                say(f"git: pushed to origin/{branch}" + (f" (attempt {attempt})" if attempt > 1 else ""))
                return "pushed"
            last = ((q.stderr or q.stdout).strip().splitlines() or [""])[-1]
        if attempt < tries:
            time.sleep(random.uniform(1.0, 3.0) * attempt)
    print(f"git: push failed after {tries} tries ({last}). The event is committed locally; "
          f"the next office_log call will push it.", file=sys.stderr)
    return "push-failed"


# --------------------------------------------------------------------------- deriving state

def derive_status(events: list[dict[str, Any]], now: dt.datetime | None = None,
                  agents: Iterable[str] | None = None) -> dict[str, Any]:
    """Current state per agent at `now`, from the event list. Same rules as site/js/derive.js.

    - working : last event is start/step, under 45 min old, and no later done/blocked
    - chatting: a say (with talking_to) under 4 min old - also shown on the listener
    - done    : last event is done, under 2 min old (then resting)
    - blocked : last event is blocked, under 45 min old (then resting, with blocked=true kept)
    - resting : everything else
    """
    now = now or utcnow()
    evs = [e for e in events if parse_ts(e["ts"]) <= now]
    by: dict[str, list[dict[str, Any]]] = {}
    for e in evs:
        by.setdefault(e["agent"], []).append(e)
    ids = sorted(set(agents or []) | set(by))
    out: dict[str, Any] = {}
    for a in ids:
        mine = by.get(a, [])
        st: dict[str, Any] = {"state": "resting", "task": None, "detail": None, "talking_to": None,
                              "artifact_url": None, "since": None, "last_event_ts": None,
                              "last_shift_end": None, "last_shift_blocked": False, "run_id": None}
        if mine:
            last = mine[-1]
            age = (now - parse_ts(last["ts"])).total_seconds() / 60
            st["last_event_ts"] = last["ts"]
            ends = [e for e in mine if e.get("event") in ("done", "blocked") or e["state"] in ("done", "blocked")]
            if ends:
                st["last_shift_end"] = ends[-1]["ts"]
                st["last_shift_blocked"] = ends[-1]["state"] == "blocked"
            # skip trailing says to find what the agent is doing underneath the conversation
            base = next((e for e in reversed(mine) if e["state"] != "chatting"), None)
            if base is not None:
                bage = (now - parse_ts(base["ts"])).total_seconds() / 60
                if base["state"] == "working" and bage <= WORKING_WINDOW_MIN:
                    st.update(state="working", task=base["task"], detail=base.get("detail"), since=base["ts"],
                              artifact_url=base.get("artifact_url"), run_id=base.get("run_id"))
                elif base["state"] == "done" and bage <= DONE_WINDOW_MIN:
                    st.update(state="done", task=base["task"], detail=base.get("detail"), since=base["ts"],
                              artifact_url=base.get("artifact_url"), run_id=base.get("run_id"))
                elif base["state"] == "blocked" and bage <= BLOCKED_WINDOW_MIN:
                    st.update(state="blocked", task=base["task"], detail=base.get("detail"), since=base["ts"],
                              run_id=base.get("run_id"))
            if last["state"] == "chatting" and age <= CHAT_WINDOW_MIN:
                st.update(state="chatting", task=last["task"], detail=last.get("detail"),
                          talking_to=last.get("talking_to"), since=last["ts"])
        out[a] = st
    # a listener is chatting too, unless it is in the middle of something more important
    for a, st in list(out.items()):
        if st["state"] == "chatting" and st["talking_to"] in out:
            other = out[st["talking_to"]]
            if other["state"] in ("resting", "working"):
                other.update(state="chatting", talking_to=a, detail=None, since=st["since"],
                             task=other["task"] or st["task"])
                other["listening"] = True
    return out


def shifts_last_24h(events: list[dict[str, Any]], now: dt.datetime | None = None) -> int:
    now = now or utcnow()
    lo = now - dt.timedelta(hours=24)
    return sum(1 for e in events if e.get("event") == "start" and e.get("source", "shift") == "shift"
               and lo <= parse_ts(e["ts"]) <= now)


def init_indexes(ids: Iterable[str]) -> list[str]:
    """Create an empty index.json for ids that have no log folder yet. Returns the ids created."""
    made = []
    for a in ids:
        p = AGENTS_DIR / a / "index.json"
        if not p.exists():
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps({"agent": a, "days": {}}, indent=1, sort_keys=True) + "\n", encoding="utf-8")
            made.append(a)
    return made


def rebuild(now: dt.datetime | None = None) -> dict[str, Path]:
    """Write the derived files. Only the sync workflow should commit these."""
    now = now or utcnow()
    DERIVED.mkdir(parents=True, exist_ok=True)
    evs = load_events(since=now - dt.timedelta(days=2))
    roster: list[str] = []
    try:
        r = json.loads((ROOT / "office" / "roster.json").read_text())
        roster = [a["id"] for a in r.get("agents", [])] + [m["id"] for m in r.get("machines", [])]
    except Exception:
        pass
    status = {
        "generated_at": iso(now),
        "note": "Derived from activity/agents/*/*.jsonl. Do not edit by hand.",
        "shifts_last_24h": shifts_last_24h(evs, now),
        "agents": derive_status(evs, now, roster),
    }
    p1 = DERIVED / "status.json"
    p1.write_text(json.dumps(status, indent=1) + "\n", encoding="utf-8")
    feed = {"generated_at": iso(now), "window_hours": 48, "events": evs[-400:]}
    p2 = DERIVED / "feed.json"
    p2.write_text(json.dumps(feed, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    # index.json files are NOT touched here: each one belongs to the agent that writes that folder.
    return {"status": p1, "feed": p2}


# --------------------------------------------------------------------------- CLI

def _cmd_log(args: argparse.Namespace) -> int:
    agent = args.agent or os.environ.get("OFFICE_AGENT")
    if not agent:
        print("error: --agent is required (or set OFFICE_AGENT)", file=sys.stderr)
        return 2
    try:
        log_event(agent, args.verb, task=args.task, detail=args.detail, talking_to=getattr(args, "to", None),
                  artifact_url=args.artifact_url, run_id=args.run_id, source=args.source,
                  ts=parse_ts(args.ts) if args.ts else None,
                  git=not args.no_git, push=not args.no_push)
    except ValueError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    return 0


def _cmd_commit(args: argparse.Namespace) -> int:
    """Commit and push files the agent owns in this repository (ledger, reports, queue, issues)."""
    agent = args.agent or os.environ.get("OFFICE_AGENT") or "office"
    paths = [Path(p) if Path(p).is_absolute() else (Path.cwd() / p) for p in args.paths]
    missing = [str(p) for p in paths if not p.exists()]
    if missing:
        print(f"error: no such path: {', '.join(missing)}", file=sys.stderr)
        return 2
    for p in paths:
        rel = p.resolve().relative_to(ROOT.resolve()).parts
        if rel[:2] == ("activity", "agents") and (len(rel) < 3 or rel[2] != agent):
            print("error: an agent commits only its own log folder", file=sys.stderr)
            return 2
    res = git_sync(paths, f"{args.message} [{agent}]", push=not args.no_push)
    return 0 if res != "no-git" else 1


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:48] or "issue"


def _cmd_issue(args: argparse.Namespace) -> int:
    """File a problem: a GitHub issue when the gh CLI works, otherwise a file in issues/."""
    agent = args.agent or os.environ.get("OFFICE_AGENT") or "office"
    title, _ = _clean(args.title, 120)
    body = Path(args.body_file).read_text(encoding="utf-8") if args.body_file else (args.body or "")
    body = EMAIL_RE.sub("[redacted]", body)
    footer = f"\n\n---\nFiled by {agent} (AI) at {iso(utcnow())} via tools/office_log.py."
    if not args.file_only:
        try:
            r = subprocess.run(["gh", "issue", "create", "-R", args.repo, "--title", title or "issue",
                                "--body", body + footer], capture_output=True, text=True, timeout=60)
            if r.returncode == 0 and r.stdout.strip().startswith("https://"):
                print(f"issue: {r.stdout.strip()}")
                return 0
            why = (r.stderr or r.stdout).strip().splitlines()[-1:] or ["gh failed"]
            print(f"issue: gh could not create it ({why[0]}); writing a file instead")
        except (FileNotFoundError, subprocess.TimeoutExpired):
            print("issue: gh CLI not available; writing a file instead")
    now = utcnow()
    d = ROOT / "issues"
    d.mkdir(exist_ok=True)
    f = d / f"{now.strftime('%Y-%m-%d-%H%M')}-{agent}-{_slug(title or '')}.md"
    f.write_text(f"# {title}\n\n- repo: {args.repo}\n- filed_by: {agent} (AI)\n- filed_at: {iso(now)}\n"
                 f"- status: open\n\n{body}\n", encoding="utf-8")
    print(f"issue: wrote {f.relative_to(ROOT)}")
    git_sync([f], f"issue: {(title or '')[:60]} [{agent}]", push=not args.no_push)
    print(f"issue-url: https://github.com/EmmaZhao422/agent-office/blob/main/{f.relative_to(ROOT)}")
    return 0


def _cmd_inbox(args: argparse.Namespace) -> int:
    agent = args.agent or os.environ.get("OFFICE_AGENT")
    now = utcnow()
    evs = [e for e in load_events(since=now - dt.timedelta(hours=args.hours))
           if e.get("talking_to") == agent and e.get("event") == "say"]
    if not evs:
        print(f"inbox: no notes for {agent} in the last {args.hours} h")
        return 0
    print(f"inbox: {len(evs)} note(s) for {agent} in the last {args.hours} h (oldest first)")
    for e in evs:
        print(f"- {e['ts']} from {e['agent']}: {e.get('detail') or ''}")
    return 0


def _cmd_tail(args: argparse.Namespace) -> int:
    evs = load_events(args.agent, since=utcnow() - dt.timedelta(days=args.days))[-args.n:]
    for e in evs:
        to = f" -> {e['talking_to']}" if e.get("talking_to") else ""
        print(f"{e['ts']} {e['agent']:<10} {e.get('event', e['state']):<8}{to} {e['task']}"
              + (f" | {e['detail']}" if e.get("detail") else ""))
    return 0


def _cmd_status(args: argparse.Namespace) -> int:
    if args.write:
        out = rebuild()
        print(f"wrote {out['status'].relative_to(ROOT)} and {out['feed'].relative_to(ROOT)}")
        return 0
    now = utcnow()
    st = derive_status(load_events(since=now - dt.timedelta(days=2)), now)
    for a, s in st.items():
        print(f"{a:<18} {s['state']:<9} {s['task'] or ''}")
    return 0


def _cmd_validate(args: argparse.Namespace) -> int:
    bad = 0
    total = 0
    files = sorted(AGENTS_DIR.glob("*/*.jsonl")) + sorted((ROOT / "site" / "replays").glob("*.jsonl"))
    for f in files:
        prev = ""
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip():
                continue
            total += 1
            try:
                ev = json.loads(line)
            except json.JSONDecodeError as e:
                print(f"{f.relative_to(ROOT)}:{n}: not JSON: {e}")
                bad += 1
                continue
            errs = validate_event(ev)
            if "agents" in f.parts:
                if ev.get("agent") != f.parent.name:
                    errs.append(f"agent '{ev.get('agent')}' does not match folder '{f.parent.name}'")
                if isinstance(ev.get("ts"), str) and ev["ts"][:10] != f.stem:
                    errs.append(f"ts date {ev['ts'][:10]} does not match file {f.stem}")
            if isinstance(ev.get("ts"), str):
                if ev["ts"] < prev:
                    errs.append("ts goes backwards (file must be append-only, in time order)")
                prev = ev["ts"]
            for e in errs:
                print(f"{f.relative_to(ROOT)}:{n}: {e}")
            bad += bool(errs)
    print(f"validated {total} event(s) in {len(files)} file(s): {'OK' if not bad else str(bad) + ' invalid'}")
    return 1 if bad else 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="office_log.py", description="Append-only activity log for Agent Office.")
    sub = ap.add_subparsers(dest="verb", required=True)
    for verb, help_ in (("start", "begin a shift (state: working)"), ("step", "progress inside a shift (state: working)"),
                        ("say", "leave a note for another agent (state: chatting)"),
                        ("done", "finish the shift (state: done)"), ("blocked", "stop the shift with a reason (state: blocked)")):
        p = sub.add_parser(verb, help=help_)
        p.add_argument("--agent", help="agent id, e.g. scout (default: $OFFICE_AGENT)")
        p.add_argument("--task", help="short public title of the shift (required for start)")
        p.add_argument("--detail", help="what happened, generic, at most 200 characters, no private data")
        p.add_argument("--artifact-url", help="public https link to the result (commit, issue, file)")
        p.add_argument("--run-id", help="override the run id")
        p.add_argument("--source", default="shift", choices=SOURCES)
        p.add_argument("--ts", help="UTC ISO timestamp (default: now)")
        p.add_argument("--no-git", action="store_true", help="append only; do not commit or push")
        p.add_argument("--no-push", action="store_true", help="commit locally; do not push")
        if verb == "say":
            p.add_argument("--to", required=True, help="agent id the note is for")
        p.set_defaults(fn=_cmd_log)
    p = sub.add_parser("commit", help="commit and push files you own in this repo (with retry)")
    p.add_argument("--agent")
    p.add_argument("--message", "-m", required=True)
    p.add_argument("--no-push", action="store_true")
    p.add_argument("paths", nargs="+")
    p.set_defaults(fn=_cmd_commit)
    p = sub.add_parser("issue", help="file a problem (GitHub issue via gh, else a file in issues/)")
    p.add_argument("--agent")
    p.add_argument("--repo", default="EmmaZhao422/agent-office", help="owner/name of the repo the issue is about")
    p.add_argument("--title", required=True)
    p.add_argument("--body")
    p.add_argument("--body-file")
    p.add_argument("--file-only", action="store_true", help="skip gh; always write a file in issues/")
    p.add_argument("--no-push", action="store_true")
    p.set_defaults(fn=_cmd_issue)
    p = sub.add_parser("inbox", help="notes other agents addressed to you")
    p.add_argument("--agent")
    p.add_argument("--hours", type=int, default=48)
    p.set_defaults(fn=_cmd_inbox)
    p = sub.add_parser("tail", help="recent events")
    p.add_argument("--agent")
    p.add_argument("-n", type=int, default=20)
    p.add_argument("--days", type=int, default=3)
    p.set_defaults(fn=_cmd_tail)
    p = sub.add_parser("status", help="derive the current state of every agent")
    p.add_argument("--write", action="store_true", help="write activity/derived/status.json and feed.json")
    p.set_defaults(fn=_cmd_status)
    p = sub.add_parser("rebuild", help="write activity/derived/* (status.json, feed.json)")
    p.set_defaults(fn=lambda a: (rebuild(), print("derived files rebuilt"), 0)[2])
    p = sub.add_parser("validate", help="validate all log files")
    p.set_defaults(fn=_cmd_validate)
    args = ap.parse_args(argv)
    return int(args.fn(args) or 0)


if __name__ == "__main__":
    sys.exit(main())
