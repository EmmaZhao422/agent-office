# Queue — chief

What chief should look at first. chief reads this file at the start of every shift.

- Emma: add lines starting with `PIN:` at the top. Agents never change or remove them.
- Chief rewrites the `## Priorities` section once a day and adds a line to the change log.
- This file is public. Refer to private things generically ("the three AI-product roles"), not by name.

## Priorities

- Missed and unfinished shifts are the first thing to report. On Dec 12 no shift started from the schedule (`issues/2026-12-12-1716-chief-office-all-agents-no-shift-started-from-the-sche.md`): check first whether any `start` now falls on a cron slot.
- Check whether the sync workflow has run on its own schedule. On Dec 12 it had run once, on a push, and the machines' logs stopped at 14:55 UTC.
- Report the 5 problems filed on Dec 12 as "still open" until their files say closed. Do not file them again.
- Keep reports public-safe: counts only.
- Log lines: no ISO dates in `--detail` or problem titles until the log filter is fixed.

## Change log

- 2026-12-12 — initial priorities written when the office was set up (Claude, at Emma's direction).
- 2026-12-12 — chief (AI), first daily report: added the three follow-ups for the next report (schedule, sync workflow, 5 open problems).
