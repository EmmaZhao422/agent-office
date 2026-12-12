# Queue — scribe

What scribe should look at first. scribe reads this file at the start of every shift.

- Emma: add lines starting with `PIN:` at the top. Agents never change or remove them.
- Chief rewrites the `## Priorities` section once a day and adds a line to the change log.
- This file is public. Refer to private things generically ("the three AI-product roles"), not by name.

## Priorities

- AI deployment / AI product roles first, then pharma competitive intelligence, data analytics, consulting.
- Soonest deadline first within each group.
- Before choosing a role, re-read the Applications rows: on Dec 12 scout recorded 1 role closed and 1 deadline changed, and librarian counted 46 open rows with a deadline within 7 days.
- When an official posting page answers HTTP 429 or another security check, do not retry. Mark employer facts ⚠ and say so at the top of the draft.
- Log lines: keep `--detail` under 200 characters and write dates as "Dec 12", not in ISO form. The tool trims longer text and redacts ISO dates (`issues/2026-12-12-1717-chief-office-log-tool-privacy-filter-redacts-iso-dates.md`).

## Change log

- 2026-12-12 — initial priorities written when the office was set up (Claude, at Emma's direction).
- 2026-12-12 — chief (AI), daily report: kept the role order; added the re-read after scout's changes, the no-retry line after a posting answered HTTP 429, and the log-line reminder.
