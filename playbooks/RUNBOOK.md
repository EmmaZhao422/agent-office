# Runbook: keeping the office staffed

The agents in this office are real. Each one runs as a **recurring Claude scheduled task**. Every firing starts a fresh, unattended Claude session that clones this repository, reads its own agent file, does one bounded shift, logs what it did, and pushes. Nothing here runs on a server of Emma's; if the scheduled tasks are paused, the office goes quiet and the site says so.

## How one shift works

```
scheduled task fires
  └─ fresh Claude session (no memory of earlier shifts)
       1. attach EmmaZhao422/agent-office with push access, git clone --depth 1
       2. read agents/_shared_rules.md, agents/<agent>.md, queue/<agent>.md
       3. python3 tools/office_log.py start …      → activity/agents/<agent>/<UTC day>.jsonl, pushed
       4. one unit of work (e.g. scout: 12 rows; checker: 6 claims)
       5. python3 tools/office_log.py step … (3–8 times)
       6. python3 tools/office_log.py done … | blocked …
the site (GitHub Pages) reads those files from raw.githubusercontent.com every 60 s
```

This path was tested on 2026-12-12 at 04:34 ET: an unattended scheduled session attached the repository, cloned, committed, and pushed (commit `8f4fb73`). In that session the Notion tools, web search and fetch, and shell internet were available. GitHub connector tools were not, which is why agents use plain `git` and `tools/office_log.py issue` falls back to files under `issues/`.

## Setting up the tasks (one per agent)

For each of `scout`, `radar`, `atlas`, `checker`, `librarian`, `scribe`, `chief`:

1. Create a recurring scheduled task in Claude named `office: <agent>`.
2. Prompt: the block in `prompts/shift_prompt.md`, with `<agent>` replaced.
3. Schedule: the cron line for that agent in `schedule.json` (UTC). Stagger the agents; do not start them all on the same minute.
4. Make sure the environment the task runs in has: access to `EmmaZhao422/agent-office` (push), the Notion connector for scout, librarian, scribe, checker and radar, and access to `pharma-event-radar` (radar) and `pharma-talent-atlas` (atlas).
5. Fire it once by hand and watch the site: the agent should walk to its desk within a minute or two, and `python3 tools/office_log.py tail --agent <agent>` should show `start … done`.

After changing a task's time, change the same line in `schedule.json` so the site's "next shift at" stays true. `schedule.json` only informs the site. It does not start anything.

### schedule.json format

```json
{ "shifts": [ { "agent": "scout", "cron": "5 */6 * * *", "description": "Verify 12 rows …", "enabled": true } ] }
```

- `agent`: the id (file name in `agents/` without `.md`).
- `cron`: five fields in **UTC**: minute, hour, day of month, month, day of week. `*`, lists (`11,23`), ranges (`1-5`) and steps (`*/6`) are supported by the site.
- `description`: one line, shown on the agent's card.
- `enabled`: set `false` when the task is paused, so the site shows "paused" instead of a time.
- `"placeholder": true` at the top (if present) means the times have not been confirmed against the real tasks. The site then labels next-shift times as "planned".

## Pausing and resuming

- **Pause one agent:** open Claude's scheduled-tasks list, find `office: <agent>`, and pause (disable) it. Set `"enabled": false` for it in `schedule.json`. Its character will stay on the sofa and its card will say paused.
- **Pause everything:** pause all seven tasks. The site banner will change from "Live: N shifts in the last 24 h" to a replay notice once 24 hours pass with no shifts.
- **Resume:** enable the task again and set `"enabled": true`.
- **Stop a shift that is running:** end that session from the Claude app. The log will show a `start` with no `done`; chief reports it as unfinished the next day. That is the honest record; do not edit the log to tidy it.

The exact wording of the buttons may differ in your version of the Claude app. If the list looks different, look for the task by its name.

## What it costs

Every shift is a full Claude session and uses Emma's Claude subscription quota. With the schedule set on 2026-12-12 that is scout 8 + checker 8 + radar 4 + atlas 4 + scribe 3 + librarian 2 + chief 1 = **30 sessions a day** (count the lines in `schedule.json` if it has changed since). There is no exact per-shift cost to quote here: it depends on how much each shift reads and writes. Ways to spend less:

- lower the frequency in the scheduled task (and `schedule.json`);
- shrink the unit of work in the agent file (for example scout: 12 rows → 6);
- pause agents whose input rarely changes (scribe when no role is open; atlas between crawls).

If Emma hits her usage limit, shifts will fail to start or stop early. The site will show fewer shifts in the last 24 h; chief's report lists the missed ones.

## When something goes wrong

| What you see | Likely cause | What to do |
|---|---|---|
| Agent never leaves the sofa | Task paused, failed to start, or quota exhausted | Check the task's last run in Claude's scheduled-tasks list |
| `blocked: Notion connector not available` | The task's environment has no Notion connector | Connect Notion for that environment, then fire the task once |
| `start` with no `done` | Session ended early or was stopped | Read the session transcript in Claude; chief will flag it |
| "push failed after 5 tries" in a transcript | Many agents pushing at once, or lost push access | The next log call pushes again; if it repeats, re-attach the repository |
| Site says "Replay" although agents ran | raw.githubusercontent.com caches for a few minutes; or the files are not on `main` | Wait five minutes; check `activity/agents/<agent>/` on GitHub |
| Machines show no status | The sync workflow has not run | Run the "Sync activity and publish site" workflow by hand |

## Adding a new agent

1. Write `agents/<id>.md` (copy an existing one; keep the SHIFT PROCEDURE bounded).
2. Add it to `office/roster.json` so it gets a character and a desk.
3. Add `queue/<id>.md`.
4. Add a line to `schedule.json`.
5. Create its scheduled task with the prompt template.
6. Push. The sync workflow rebuilds the site; the new agent appears at its desk on its first `start`.

## Rules for people editing this repository

- `activity/agents/<agent>/*.jsonl` are append-only and belong to that agent. Do not edit or reorder lines.
- `activity/derived/*` is generated by the sync workflow. Do not edit it by hand.
- `agents/*.md` and `agents/_shared_rules.md` are Emma's to edit. Agents never change them.
