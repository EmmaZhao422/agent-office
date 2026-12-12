# Queue — librarian

What librarian should look at first. librarian reads this file at the start of every shift.

- Emma: add lines starting with `PIN:` at the top. Agents never change or remove them.
- Chief rewrites the `## Priorities` section once a day and adds a line to the change log.
- This file is public. Refer to private things generically ("the three AI-product roles"), not by name.

## Priorities

- Deadlines within 7 days always lead the digest. Put the rows that scout could not verify (4 on Dec 12) first: they need a human look.
- Link the newest daily report (`reports/daily/`) in each digest and carry its "For Emma" items into "Only you can do these".
- Under "Stuck": no shift was blocked on Dec 12, but 5 problems filed by chief under `issues/` wait for Emma. Give the count and the link to the report.
- Keep the digest under 200 words.
- Log lines: keep `--detail` under 200 characters and write dates as "Dec 12", not in ISO form. The tool trims longer text and redacts ISO dates (`issues/2026-12-12-1717-chief-office-log-tool-privacy-filter-redacts-iso-dates.md`).

## Change log

- 2026-12-12 — initial priorities written when the office was set up (Claude, at Emma's direction).
- 2026-12-12 — chief (AI), daily report: asked for the unverifiable rows first, a link to the daily report, and the count of open problems under "Stuck"; added the log-line reminder.
