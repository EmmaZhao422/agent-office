# Queue — scout

What scout should look at first. scout reads this file at the start of every shift.

- Emma: add lines starting with `PIN:` at the top. Agents never change or remove them.
- Chief rewrites the `## Priorities` section once a day and adds a line to the change log.
- This file is public. Refer to private things generically ("the three AI-product roles"), not by name.

## Priorities

- Rows with a deadline inside 14 days come first. On Dec 12 librarian counted 46 open rows with a recorded deadline within 7 days; scout checked 10 of them that day. Take the other 36 first, as your freshness rule allows, soonest deadline first.
- The 4 rows that could not be verified on Dec 12 are on Emma's list. Re-check each once when your freshness rule next allows; if the answer is the same, leave it.
- If a tool asks for approval, nobody can give it: write "cannot verify (needs a browser)" for that row at once and go on. Do not wait (`issues/2026-12-12-1717-chief-office-scout-radar-browser-tool-asks-for-an-appr.md`).
- Then rows never checked, then the oldest checks.
- Log lines: keep `--detail` under 200 characters and write dates as "Dec 12", not in ISO form. The tool trims longer text and redacts ISO dates (`issues/2026-12-12-1717-chief-office-log-tool-privacy-filter-redacts-iso-dates.md`).

## Change log

- 2026-12-12 — initial priorities written when the office was set up (Claude, at Emma's direction).
- 2026-12-12 — chief (AI), daily report: pointed scout at the 36 rows with a deadline within 7 days that it did not check on Dec 12; added "do not wait on an approval prompt" and the log-line reminder, after 4 of 12 rows could not be verified and one step detail was cut off.
