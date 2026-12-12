# Hooking interactive Claude Code sessions into the office

The scheduled shift agents log for themselves (`tools/office_log.py start … done`). This folder is for the other case: you are working in Claude Code yourself, you call one of the agents as a subagent ("use the checker agent on this brief"), and you want that to show up in the office without anyone remembering to log it.

## Set-up

1. Work in a checkout of this repository (the hook imports `tools/office_log.py`), or set `OFFICE_ROOT` to one.
2. Copy the `hooks` block from `settings.example.json` into `.claude/settings.json` (project) or `~/.claude/settings.json` (all projects). If the file already has a `hooks` block, merge the three entries into it.
3. Install the agents as subagents (see `agents/README.md`).
4. Run `/hooks` in Claude Code to confirm the three hooks are registered.

## What gets logged

| Claude Code event | Office event |
|---|---|
| `SubagentStart` for an agent on the roster | `<agent> start` (the character walks to its desk) |
| `SubagentStop` for that agent | `<agent> done` |
| `PreToolUse` of the `Agent` tool (called `Task` in older versions) | `<caller> say → <agent>` (the two meet at the table) |

Events carry `"source": "hook"`. By default they are committed locally and **not pushed**; set `OFFICE_HOOK_PUSH=1` to push each one. Subagents that are not on the roster (Explore, general-purpose, and so on) are ignored.

## What to verify

The hook event names and input fields were checked against the Claude Code hooks reference on 2026-12-12 (`SubagentStart`, `SubagentStop`, `PreToolUse`; input fields `hook_event_name`, `agent_type`, `agent_id`, `tool_name`, `tool_input.subagent_type`; `"async": true` for command hooks; `${CLAUDE_PROJECT_DIR}`). They have changed between versions before. **Verify against current Claude Code docs**, and note that the script has been tested with hand-made payloads (`tests/test_office_log.py, test_hook_payloads`), not inside a live Claude Code session. To watch it work, run Claude Code with `OFFICE_HOOK_DEBUG=1` and look for `office_hook:` lines.

## Privacy

The log is public. The hook writes "delegated a task" rather than your prompt. `OFFICE_HOOK_DETAIL=1` adds the Agent tool's short description; leave it off unless your descriptions are always safe to publish.
