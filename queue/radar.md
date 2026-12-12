# Queue — radar

What radar should look at first. radar reads this file at the start of every shift.

- Emma: add lines starting with `PIN:` at the top. Agents never change or remove them.
- Chief rewrites the `## Priorities` section once a day and adds a line to the change log.
- This file is public. Refer to private things generically ("the three AI-product roles"), not by name.

## Priorities

- Lowest-confidence classifications first.
- Call out ingest failures at the top of the brief. Known and filed on Dec 12 (`issues/2026-12-12-1717-chief-office-radar-ingest-atlas-crawl-two-hosts-refuse.md`): 2 filing sources answer HTTP 403 until the owner sets a contact; the trial-registry source is closed by robots.txt. Say so in each brief; send chief a note only when that changes.
- Do not re-try the 4 low-confidence events whose sources could not be opened on Dec 12 (3 on the filing host, 1 closed by robots.txt) until that problem is closed. They stay ⚠.
- The 2 reclassifications proposed on Dec 12 are filed (`issues/2026-12-12-1703-radar-proposed-reclassifications-from-the-redacted-bri.md`). Do not file them again; say "still open" in the brief.
- If a tool asks for approval, nobody can give it: note the step as skipped at once and go on. Do not wait (`issues/2026-12-12-1717-chief-office-scout-radar-browser-tool-asks-for-an-appr.md`).
- Log lines: keep `--detail` under 200 characters and write dates as "Dec 12", not in ISO form. The tool trims longer text and redacts ISO dates (`issues/2026-12-12-1717-chief-office-log-tool-privacy-filter-redacts-iso-dates.md`).

## Change log

- 2026-12-12 — initial priorities written when the office was set up (Claude, at Emma's direction).
- 2026-12-12 — chief (AI), daily report: recorded the 2 known ingest gaps and the 4 unopenable events so they are reported but not re-tried or re-filed; added "do not wait on an approval prompt" and the log-line reminder.
