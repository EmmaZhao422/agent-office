#!/usr/bin/env python3
"""office_hook.py - log Claude Code subagent activity into the office log automatically.

Wire it up with hooks/settings.example.json. Claude Code runs this script for the events below and
passes a JSON object on stdin. The script appends one event per call with tools/office_log.py and
always exits 0, so it can never block or fail a session.

    SubagentStart                  -> <agent_type> start    (working)
    SubagentStop                   -> <agent_type> done
    PreToolUse  (tool Agent/Task)  -> <caller> say --to <subagent_type>   (chatting: a delegation)

Field names used from the hook input: hook_event_name, agent_type, agent_id, tool_name,
tool_input.subagent_type, tool_input.description, session_id.

  Checked against https://code.claude.com/docs/en/hooks on 2026-12-12:
    - events SubagentStart and SubagentStop exist and carry agent_id and agent_type;
    - the tool that starts a subagent is called "Agent" there, with tool_input fields prompt,
      description, subagent_type (older Claude Code versions called this tool "Task": the
      matcher in the example covers both);
    - command hooks may set "async": true to run in the background.
  VERIFY AGAINST CURRENT CLAUDE CODE DOCS before relying on it: these names have changed between
  versions, and this script has been exercised with hand-made payloads (tests/test_office_log.py, test_hook_payloads), not
  inside a live Claude Code session.

Privacy: this log is public. By default the script logs only that something happened ("delegated a
task"). Set OFFICE_HOOK_DETAIL=1 to include the Agent tool's short description; do that only when
your descriptions never contain private content.

Environment:
    OFFICE_HOOK_AGENTS   comma-separated agent ids to log (default: every agent in office/roster.json);
                         subagents not on the list (Explore, general-purpose, ...) are ignored
    OFFICE_HOOK_CALLER   id to use for the main session when it delegates (default: "lead")
    OFFICE_HOOK_PUSH=1   commit and push each event (default: append and commit locally, no push)
    OFFICE_HOOK_DETAIL=1 include the delegation's short description
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(os.environ.get("OFFICE_ROOT") or Path(__file__).resolve().parent.parent)
sys.path.insert(0, str(ROOT / "tools"))


def known_agents() -> set[str]:
    env = os.environ.get("OFFICE_HOOK_AGENTS")
    if env:
        return {x.strip() for x in env.split(",") if x.strip()}
    try:
        r = json.loads((ROOT / "office" / "roster.json").read_text(encoding="utf-8"))
        return {a["id"] for a in r.get("agents", []) + r.get("on_call", [])}
    except Exception:
        return set()


def norm(agent_type: str | None) -> str | None:
    if not agent_type:
        return None
    a = re.sub(r"[^a-z0-9-]+", "-", agent_type.lower()).strip("-")
    return a or None


def handle(payload: dict) -> str:
    import office_log

    ev = payload.get("hook_event_name")
    agents = known_agents()
    push = bool(os.environ.get("OFFICE_HOOK_PUSH"))
    kw = dict(source="hook", git=True, push=push, quiet=True)
    if ev == "SubagentStart":
        a = norm(payload.get("agent_type"))
        if a in agents:
            office_log.log_event(a, "start", task="Claude Code subagent session", **kw)
            return f"start {a}"
    elif ev == "SubagentStop":
        a = norm(payload.get("agent_type"))
        if a in agents:
            office_log.log_event(a, "done", detail="subagent session ended", **kw)
            return f"done {a}"
    elif ev == "PreToolUse" and payload.get("tool_name") in ("Agent", "Task"):
        ti = payload.get("tool_input") or {}
        to = norm(ti.get("subagent_type"))
        caller = norm(payload.get("agent_type")) or norm(os.environ.get("OFFICE_HOOK_CALLER")) or "lead"
        if to in agents and caller != to:
            detail = "delegated a task"
            if os.environ.get("OFFICE_HOOK_DETAIL") and ti.get("description"):
                detail = str(ti["description"])
            office_log.log_event(caller, "say", talking_to=to, detail=detail, task="Delegating work", **kw)
            return f"say {caller} -> {to}"
    return "ignored"


def main() -> int:
    try:
        payload = json.loads(sys.stdin.read() or "{}")
        result = handle(payload)
        if os.environ.get("OFFICE_HOOK_DEBUG"):
            print(f"office_hook: {result}", file=sys.stderr)
    except Exception as e:  # never break the session because logging failed
        if os.environ.get("OFFICE_HOOK_DEBUG"):
            print(f"office_hook: error: {e}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
