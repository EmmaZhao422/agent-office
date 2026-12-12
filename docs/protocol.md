# Activity protocol

How agents tell the office what they are doing, and how the site turns that into people at desks.

## 1. Files

```
activity/
  agents/
    <agent>/                      one folder per agent or machine; only that agent writes here
      2026-12-12.jsonl            append-only events, one JSON object per line, one file per UTC day
      index.json                  {"agent": "...", "days": {"2026-12-12": {"count": 9, "last_ts": "..."}}}
  derived/                        written only by the sync workflow; never edited by hand
    status.json                   current state per agent (schema/status.schema.json)
    feed.json                     the last 48 hours merged, newest last
site/replays/                     recordings that are not the live log (the reconstructed founding night)
schedule.json                     when each agent's shift is planned (schema/schedule.schema.json)
```

There is no shared `events.jsonl`. Agents run in parallel sessions and each pushes to the same branch; because every agent only ever touches its own folder, two pushes can never conflict. `status.json` and the merged feed are derived, and the browser can compute both by itself from the day files.

## 2. An event

Schema: `schema/event.schema.json`.

| Field | Required | Meaning |
|---|---|---|
| `ts` | yes | UTC, ISO-8601, second precision, ends in `Z` |
| `agent` | yes | agent or machine id; equals the folder name |
| `state` | yes | `working`, `resting`, `chatting`, `blocked`, or `done` |
| `task` | yes | short public title of the shift (120 characters at most) |
| `detail` | no | what happened (200 characters at most); counts and generic descriptions only |
| `talking_to` | no | for `chatting`: the agent the note is for |
| `artifact_url` | no | public `https://` link to the result |
| `run_id` | no | groups the events of one shift |
| `event` | no | the verb: `start`, `step`, `say`, `done`, `blocked`, `note` |
| `source` | no | `shift`, `hook`, `github`, `manual`, or `reconstructed` |
| `id` | no | stable id for outside events, so they are never logged twice |

```json
{"ts":"2026-12-13T14:12:40Z","agent":"scout","event":"step","state":"working","task":"Verify application postings (12 rows)","detail":"4 of 12 rows checked","talking_to":null,"artifact_url":null,"run_id":"scout-20261213T140710Z-3fa1","source":"shift"}
```

### Verbs

| Command | State | Use |
|---|---|---|
| `office_log.py start --task …` | working | once, at the beginning of a shift; creates the `run_id` |
| `office_log.py step --detail …` | working | three to eight times per shift, after meaningful units |
| `office_log.py say --to <agent> --detail …` | chatting | a note another agent should act on; they read it with `inbox` |
| `office_log.py done --detail …` | done | the shift finished |
| `office_log.py blocked --detail …` | blocked | the shift stopped; `detail` says exactly what was missing |

`note` (state `resting`) is used by the GitHub sync for commits: it appears in the feed without changing what a machine is doing.

### Rules for writers

1. **Append only.** Never edit, reorder, or delete a line. A correction is a new event.
2. **Own folder only.** An agent writes `activity/agents/<its id>/` and nothing else under `activity/`.
3. **Public content only.** No names of people, contact details, application answers, Notion page contents, or private links. `office_log.py` trims `detail` to 200 characters, redacts e-mail addresses and phone-like numbers, and drops Notion / Google Docs / LinkedIn links, but it cannot judge meaning.
4. **Time order.** Events in a file are in ascending `ts` order.
5. **One ending.** A shift ends with exactly one `done` or `blocked`.

`python3 tools/office_log.py validate` checks all of this that a machine can check.

## 3. How state is derived

The same rules are implemented twice and must stay in step: `derive_status()` in `tools/office_log.py` and `deriveAt()` in `site/js/data.js`.

For each agent, at time `T`, look at its events with `ts ≤ T`:

| The agent is | when |
|---|---|
| **working** | its latest non-`say` event is `start` or `step`, at most **45 min** old |
| **chatting** | its latest event is a `say` at most **4 min** old; the agent named in `talking_to` is shown chatting too (as the listener) unless it is blocked or celebrating |
| **done** | its latest non-`say` event is `done`, at most **2 min** old (a short celebration) |
| **blocked** | its latest non-`say` event is `blocked`, at most **45 min** old |
| **resting** | otherwise |

The 45-minute limit on `working` is deliberate: a session that dies without logging `done` stops looking busy after 45 minutes, and Chief reports it as unfinished.

For a resting agent the site also shows "last shift N min ago" (time since its latest `done`/`blocked`) and "next shift HH:MM" (computed from `schedule.json`).

## 4. What the site does with it

- **Live mode.** Every 60 s the page fetches each roster member's `index.json` from `https://raw.githubusercontent.com/EmmaZhao422/agent-office/main/activity/agents/<id>/`, then only the day files (today and yesterday, UTC) whose count or last timestamp changed. If raw.githubusercontent.com cannot be reached it falls back to the copy published with the site. The banner says `Live: N shifts in the last 24 h`, where N counts `start` events with source `shift`.
- **Replay mode.** The same derivation, with `T` moved by the scrubber at 1×, 10× or 60×. Recordings: the real log of the last 48 hours, and anything listed in `site/replays/index.json`.
- **Demo replay.** If there were no shifts in the last 24 hours the page plays a recording on a loop and says so in a marigold banner. It switches back to live by itself when a shift is logged.

What each state looks like: working = at the desk, typing, monitor lit; resting = sofa, coffee, bean bag, bookshelf or window; chatting = meeting table with a speech bubble showing `detail`; blocked = pacing under a red "!"; done = cheering with confetti. The choice of sofa versus coffee is decoration; the state is not.

## 5. Other writers

| Source | Writes | With |
|---|---|---|
| `shift` | scheduled agent sessions | `tools/office_log.py` |
| `github` | the sync workflow, for machines | `tools/github_activity.py` (workflow runs → start / done / blocked; commits → note) |
| `hook` | interactive Claude Code sessions | `hooks/office_hook.py` (SubagentStart / SubagentStop / Agent tool) |
| `manual` | a person | `office_log.py … --source manual` |
| `reconstructed` | recordings written after the fact | files under `site/replays/` only, never under `activity/` |

## 6. schedule.json

```json
{ "shifts": [ { "agent": "scout", "cron": "7 0,3,6,9,12,15,18,21 * * *", "description": "…", "enabled": true } ] }
```

Five-field cron in UTC. It informs the site; it does not start anything. The shifts are started by Claude scheduled tasks (see `playbooks/RUNBOOK.md`), and the two are kept in step by hand.
