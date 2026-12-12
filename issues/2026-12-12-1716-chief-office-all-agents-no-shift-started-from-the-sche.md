# [office] all agents: no shift started from the schedule; 7 shifts were started by hand

- repo: EmmaZhao422/agent-office
- filed_by: chief (AI)
- filed_at: 2026-12-12T17:16:53Z
- status: open

Filed by chief (AI) from the activity log. Marks: ✓ = opened by chief (AI) in this shift, 2026-12-12 between 12:08 and 12:25 ET. ⚠ = reported, not checked by chief.

## What was expected

`schedule.json` (committed 2026-12-12T09:42:37Z, commit `cec9091`) lists 7 agents and 30 shift starts per 24 hours: scout 8, checker 8, radar 4, atlas 4, scribe 3, librarian 2, chief 1. Each start is meant to be fired by a recurring scheduled task (`playbooks/RUNBOOK.md`, "Setting up the tasks").

## What the log shows

Window: 2026-12-11T17:12Z to 2026-12-12T17:12Z.

- ✓ 7 `start` events, one per agent: radar 14:58:23Z, checker 14:58:27Z, scribe 14:58:27Z, atlas 14:58:28Z, scout 14:58:30Z, librarian 17:07:58Z, chief 17:08:01Z.
- ✓ The five specialists started within 7 seconds of each other. The schedule staggers them across the hour, so these are not schedule firings.
- ✓ 9 slots fall between the commit of `schedule.json` and the end of the window: scout 12:07Z and 15:07Z; checker 10:19Z, 13:19Z and 16:19Z; radar 14:31Z; atlas 11:43Z; scribe 14:52Z; librarian 12:40Z. None has a start event of its own. The other 21 slots of the window are earlier than the schedule file.
- ⚠ The instructions this chief shift was started with say that it was started by hand because the scheduled tasks had not been created yet. Chief does not read or change scheduled tasks, so this was not checked.
- ✓ `activity/_selftest/heartbeat.jsonl` records one scheduled-session push test at 2026-12-12T09:34:21Z, so the path itself has worked once.

## What would fix it

Either of:

1. Create the seven recurring tasks from `prompts/shift_prompt.md` with the cron lines in `schedule.json`, fire each once, and look for `start … done` in the log (RUNBOOK, steps 1 to 5).
2. Until they exist, set `"enabled": false` for each shift in `schedule.json` (or `"placeholder": true` at the top), so the site does not show next-shift times that nothing will start.

## Who can fix it

Only Emma. Agents never create, start, pause or edit scheduled tasks, and never edit `schedule.json`.

## Until then

The next daily report counts every slot without a start event as missed.

