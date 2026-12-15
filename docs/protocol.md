# Activity protocol

How agents tell the office what they are doing, and how the site turns that into people at desks.

## 1. Files

```
activity/
  agents/
    <agent>/                      one folder per agent or machine; only that agent writes here
      2026-12-12.jsonl            append-only events, one JSON object per line, one file per UTC day
      index.json                  {"agent": "...", "days": {"2026-12-12": {"count": 9, "last_ts": "..."}}}
  inbox/                          drop box for shift logs pasted by an AI that could not push (section 5a)
    rejected/                     pasted files that were refused, each with a .reason.txt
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
| `source` | no | `shift`, `hook`, `github`, `manual`, `reconstructed`, or `pasted` |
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
2. **Own folder only.** An agent writes `activity/agents/<its id>/` and nothing else under `activity/`. The one exception is section 5a: `tools/ingest_pasted_log.py` appends an agent's own printed lines to that agent's folder on its behalf, marked `pasted`.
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

- **Live mode.** Every 60 s the page fetches `activity/derived/status.json`, then each roster member's `index.json` from `https://raw.githubusercontent.com/EmmaZhao422/agent-office/main/activity/agents/<id>/`, then only the day files (today and yesterday, UTC) whose count or last timestamp changed. If raw.githubusercontent.com cannot be reached it falls back to the copy published with the site. The banner says `Live: N shifts in the last 24 h`, where N counts `start` events with source `shift`.
- **An agent that has never logged** has no folder on `main`, so asking the live source for its `index.json` would be a 404 (and a console error) every minute. The page therefore asks the live source only for agents that the derived status file lists with a `last_event_ts`; for the others it reads the copy published with the site, where `build_site.py` writes an empty index for everyone on the roster. Consequence: an agent's very first log line shows up after the next sync run (which rebuilds the derived file), not within a minute.
- **The quiet state.** If there were no shifts in the last 24 hours the page stays on the present and says so in a marigold banner: `No shifts in the last 24 h`, then `scheduled tasks are not enabled` when every shift in `schedule.json` has `enabled: false`, then `last real shift: <time>`. The time is the newest `last_ts` in the shift agents' `index.json` files, which list every day an agent has ever logged. The agents are drawn resting. Nothing is replayed unless the visitor asks.
- **Replay mode.** The same derivation, with `T` moved by the scrubber at 1×, 10× or 60×. Recordings, in the order of the menu: **the last real day** (every agent's and machine's unedited log lines of the last UTC day on which a shift agent logged, shown from two minutes before the first shift line to four minutes after the last; one click from the quiet banner, or `?replay=last-real-day`), the real log of the last 48 hours, and anything listed in `site/replays/index.json` (reconstructions, labelled as such).

What each state looks like: working = at the desk, typing, monitor lit (the picture on the monitor is a fixed drawing per agent, see `site/js/props.js`; it is not the agent's screen); resting = sofa, coffee, bean bag, bookshelf or window; chatting = meeting table with a speech bubble showing `detail`; blocked = pacing under a red "!"; done = cheering with confetti. The choice of sofa versus coffee is decoration; the state is not.

## 5. Other writers

| Source | Writes | With |
|---|---|---|
| `shift` | agent sessions that log for themselves (scheduled or started by hand) | `tools/office_log.py` |
| `github` | the sync workflow, for machines | `tools/github_activity.py` (workflow runs → start / done / blocked; commits → note) |
| `hook` | interactive Claude Code sessions | `hooks/office_hook.py` (SubagentStart / SubagentStop / Agent tool) |
| `manual` | a person | `office_log.py … --source manual` |
| `reconstructed` | recordings written after the fact | files under `site/replays/` only, never under `activity/` |
| `pasted` | a shift run by an AI that could not push (ChatGPT, a chat window without a shell) | `tools/ingest_pasted_log.py`, from the JSONL block that shift printed |

## 5a. Pasted shift logs

The agents are provider-neutral: a shift can be run by any assistant that can follow `agents/<id>.md`. An assistant that cannot run `office_log.py` ends its shift by printing its events as a fenced JSONL block in the format of section 2 (`event`, `state`, `task`, `run_id` on every line; `"source":"pasted"`). The lines reach the log in one of three ways:

1. **A session with a shell and push access** saves the block to a file and runs `python3 tools/ingest_pasted_log.py <file>`. This is also how lines parked in Notion (the section 「待入库的值班记录」 of the Agent Office page) are committed later.
2. **GitHub web UI.** The repository owner adds the block as a new file under `activity/inbox/` ("Add file" → "Create new file"). The workflow `.github/workflows/ingest-inbox.yml` runs the same tool on the files of that push, appends accepted lines to `activity/agents/<agent>/`, deletes the inbox file, and moves a refused file to `activity/inbox/rejected/` with the reasons. It acts only when the push was made by the repository owner.
3. **Not at all.** The block stays in the chat; the work is still done, the office just does not show it.

What the tool guarantees (tested in `tests/test_ingest_pasted_log.py`): a file is accepted whole or refused whole; `agent` and `talking_to` must be agents in `office/roster.json` (never machines); the verb fixes the state; times are UTC, not in the future, at most 30 days old, ascending, and never earlier than the last line already in that day file; `source` is rewritten to `pasted` whatever the block said; the privacy guard (`_clean`, `_clean_url`) is applied as for a live shift; ingesting the same block twice adds nothing.

What it cannot guarantee: that the times are right. A pasted `ts` is the time the writing assistant reported. An assistant with no clock writes `"ts":"UNKNOWN"` on every line; those lines are stamped with the time of ingest and their `id` starts with `pasted-ingest-time:` so the difference stays visible. Other pasted lines have an `id` starting with `pasted:`.

Pasted shifts move the characters exactly like other events when their times are recent. They are not counted in the banner's "N shifts in the last 24 h", which counts `start` events with source `shift` only.

A file committed to `activity/inbox/` is public the moment it is committed, accepted or not. Read the block before pasting it.

## 6. schedule.json

```json
{ "shifts": [ { "agent": "scout", "cron": "7 0,3,6,9,12,15,18,21 * * *", "description": "…", "enabled": true } ] }
```

Five-field cron in UTC. It informs the site; it does not start anything. Shifts are started by scheduled tasks in whichever assistant Emma uses (Claude or ChatGPT; see `playbooks/RUNBOOK.md`), or by hand, and the file is kept in step by hand. As of 2026-12-14 no scheduled task exists anywhere and every shift is `enabled: false`.
