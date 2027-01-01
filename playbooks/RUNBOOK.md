# Runbook: keeping the office staffed

**Status, 2027-01-01: partly staffed.** Four agents have a Claude scheduled task, created at Emma's request: scout (every second day), bridge (Tuesday and Friday), radar (Monday), atlas (Thursday), named `office: <agent>｜…`. checker, scribe, librarian and chief have none and run by hand. Before that, seven shifts ran by hand on 2026-12-12, and bridge and scout ran by hand on 2027-01-01. `schedule.json` carries the real times.

The agents are provider-neutral: the same `agents/<agent>.md` files can be run by Claude or by ChatGPT (or anything else that can follow them). A shift is a fresh session that reads its agent file, does one bounded unit of work, and logs it. Nothing here runs on a server of Emma's. This runbook covers both products:

| | Claude | ChatGPT |
|---|---|---|
| Prompt | `prompts/shift_prompt.md` | `prompts/chatgpt/<agent>.md` |
| Reads the rules from | its clone of this repository | the prompt itself (self-contained), plus the queue from the public repository |
| Log | pushes it itself with `tools/office_log.py` | prints a `jsonl` block; ingested afterwards (`tools/ingest_pasted_log.py`, or `activity/inbox/` on GitHub) |
| Repository files (ledger, report, brief, note) | commits them itself | prints them; someone with push access commits them |
| Notion | connector in the task's environment | the Notion app; writes may ask for approval |
| Set-up guide | this file, "Setting up under Claude" | `prompts/chatgpt/README.md` |

How often to run each agent, for one person: `docs/HANDOVER_TO_ANOTHER_AI.md` recommends scout and librarian daily, checker and radar twice a week, chief weekly, atlas and scribe by hand. That is about 19 scheduled runs a week. The crons in `schedule.json` are the original plan of 30 a day; nobody needs that.

## How one shift works (a session that can push)

```
a scheduled task fires, or Emma starts the session by hand
  └─ fresh session (no memory of earlier shifts)
       1. attach EmmaZhao422/agent-office with push access, git clone --depth 1
       2. read agents/_shared_rules.md, agents/<agent>.md, queue/<agent>.md
       3. python3 tools/office_log.py start …      → activity/agents/<agent>/<UTC day>.jsonl, pushed
       4. one unit of work (e.g. scout: 12 rows; checker: 6 claims)
       5. python3 tools/office_log.py step … (3–8 times)
       6. python3 tools/office_log.py done … | blocked …
the site (GitHub Pages) reads those files from raw.githubusercontent.com every 60 s
```

This path was tested on 2026-12-12 at 04:34 ET: an unattended scheduled session attached the repository, cloned, committed, and pushed (commit `8f4fb73`). In that session the Notion tools, web search, and shell internet were available. GitHub connector tools and the `gh` CLI were not, which is why agents use plain `git` and `tools/office_log.py issue` falls back to files under `issues/`. The cloud-browser tool and web fetch asked for an approval nobody could give (two shifts idled for about two hours); shared rule 12 now forbids waiting on such a prompt.

A session that cannot push (ChatGPT, a chat without a shell) does steps 2, 4 and the same events, and prints them at the end instead:

```
  └─ ... one unit of work ...
       prints: 3-line summary + ```jsonl block of events (source "pasted")
Emma, or a later session with push access
  └─ python3 tools/ingest_pasted_log.py <file>      or: GitHub web page → Add file in activity/inbox/ → workflow validates and appends
```

## Before either product: the private context

Every shift prompt has one slot, `<<PRIVATE CONTEXT — paste from Notion>>`. The text that goes there lives on one private page in Emma's Notion, one block per agent. It names the Notion pages, the formats and the language; the public files never do. `docs/HANDOVER_TO_ANOTHER_AI.md` has the checklist of what each block must hold. Never commit a filled-in prompt.

## Setting up under ChatGPT

Follow `prompts/chatgpt/README.md`: one shift by hand first, then a scheduled task per agent (a Plus account has room for five), then, if wanted, a Project for talking to the agents. It also lists what OpenAI's documentation confirms and what is unverified.

## Setting up under Claude (one task per agent)

Only Emma creates scheduled tasks; agents and maintainer sessions do not. For each agent you want to run by itself:

1. Create a recurring scheduled task in Claude named `office: <agent>`.
2. Prompt: the block in `prompts/shift_prompt.md`, with `<agent>` replaced and the private context pasted in.
3. Schedule: the cadence you chose (see the table in `docs/HANDOVER_TO_ANOTHER_AI.md`), and write the same time as a UTC cron into that agent's line in `schedule.json` with `"enabled": true`. Stagger the agents; do not start them all on the same minute.
4. Make sure the environment the task runs in has: access to `EmmaZhao422/agent-office` (push), the Notion connector for scout, librarian, scribe, checker, radar and atlas, and access to `pharma-event-radar` (radar) and `pharma-talent-atlas` (atlas). Approve up front every permission the task will need; a run cannot ask later.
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

- **Pause one agent:** open the scheduled-tasks list of the product that runs it (Claude's scheduled tasks, or **Scheduled** in ChatGPT), find `office: <agent>`, and pause it. Set `"enabled": false` for it in `schedule.json`. Its character will rest and its row will say "no schedule yet".
- **Pause everything:** pause all seven tasks. Once 24 hours pass with no shifts, the site banner changes from "Live: N shifts in the last 24 h" to "No shifts in the last 24 h", says whether the scheduled tasks are enabled (from `schedule.json`), gives the time of the last real shift, and offers a replay of that day's real log.
- **Resume:** enable the task again and set `"enabled": true`.
- **Stop a shift that is running:** end that session or chat. The log will show a `start` with no `done`; chief reports it as unfinished the next day. That is the honest record; do not edit the log to tidy it.

The exact wording of the buttons may differ in your version of either app. If the list looks different, look for the task by its name.

## What it costs

Every shift is a full assistant session and draws on the subscription it runs under (Claude's quota, or ChatGPT's plan allowance; OpenAI states that a scheduled task uses allowance even when it posts no update). The schedule drawn up on 2026-12-12 was scout 8 + checker 8 + radar 4 + atlas 4 + scribe 3 + librarian 2 + chief 1 = **30 sessions a day**; it never ran. The cadence recommended now is about **19 a week**. There is no per-shift cost to quote: nobody has measured one, and it depends on how much each shift reads and writes. With ChatGPT, count Emma's own minutes too: approving Notion writes, and pasting the log block if she wants the site to show the shift. Ways to spend less:

- lower the frequency in the scheduled task (and `schedule.json`);
- shrink the unit of work in the agent file (for example scout: 12 rows → 6);
- pause agents whose input rarely changes (scribe when no role is open; atlas between crawls).

If the usage limit is reached, shifts will fail to start or stop early. The site will show fewer shifts in the last 24 h; chief's report lists the missed ones.

## When something goes wrong

| What you see | Likely cause | What to do |
|---|---|---|
| Agent never leaves the sofa | No task exists (the state on 2026-12-14); or it is paused, failed to start, or out of quota; or the shift ran in ChatGPT and its log was never pasted | Check the task's last run in the product that runs it; for ChatGPT, look for the `jsonl` block at the end of the chat |
| A ChatGPT task shows "paused" or waits | An action needed approval (often a Notion write), or the task's chat was deleted | Open **Scheduled**, review and approve or decline; consider "Allow read-only tools" and pasting Notion output by hand |
| A file sits in `activity/inbox/rejected/` | The pasted block broke a rule | Read the `.reason.txt` next to it, fix the block, add it again as a new file |
| A pasted file stays in `activity/inbox/` untouched | The push was not made by the repository owner, or the file name has spaces or odd characters | Add it again yourself with a plain name ending `.jsonl` |
| `blocked: … Notion …` | The session could not read Notion | Connect Notion for that environment or account (Claude: the task's environment; ChatGPT: Settings > Plugins > Notion), then run the shift once |
| `start` with no `done` | Session ended early or was stopped | Read the session transcript; chief will flag it |
| "push failed after 5 tries" in a transcript | Many agents pushing at once, or lost push access | The next log call pushes again; if it repeats, re-attach the repository |
| Site says "No shifts in the last 24 h" although agents ran | raw.githubusercontent.com caches for a few minutes; or the files are not on `main` | Wait five minutes; check `activity/agents/<agent>/` on GitHub |
| Machines show no status | The sync workflow has not run | Run the "Sync activity and publish site" workflow by hand |

## Adding a new agent

1. Write `agents/<id>.md` (copy an existing one; keep the SHIFT PROCEDURE bounded).
2. Add it to `office/roster.json` so it gets a character and a desk.
3. Add `queue/<id>.md`.
4. Add a line to `schedule.json`.
5. Add `prompts/chatgpt/<id>.md` and the agent's block on the private-context page; create a scheduled task only when it should run by itself.
6. Push. The sync workflow rebuilds the site; the new agent appears at its desk on its first `start`.

## Rules for people editing this repository

- `activity/agents/<agent>/*.jsonl` are append-only and belong to that agent. Do not edit or reorder lines.
- `activity/derived/*` is generated by the sync workflow. Do not edit it by hand.
- `agents/*.md` and `agents/_shared_rules.md` are Emma's to edit. Agents never change them.
