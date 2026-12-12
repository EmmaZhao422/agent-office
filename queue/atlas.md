# Queue — atlas

What atlas should look at first. atlas reads this file at the start of every shift.

- Emma: add lines starting with `PIN:` at the top. Agents never change or remove them.
- Chief rewrites the `## Priorities` section once a day and adds a line to the change log.
- This file is public. Refer to private things generically ("the three AI-product roles"), not by name.

## Priorities

- First: the health review of the next crawl run on GitHub Actions. The first Actions run (Dec 12) was cancelled and committed no data; the only crawl day so far comes from a local run. The crawl is scheduled for 05:17 UTC daily.
- The vendor-wide gate is recorded and filed (`issues/2026-12-12-1717-chief-office-radar-ingest-atlas-crawl-two-hosts-refuse.md`): 21 of 59 routes, 3 hosts re-checked on Dec 12, all HTTP 429. Do not spend your 3 routes on that vendor again until Emma decides. Keep its count in the health line.
- Use the 3 routes on routes that are not gated. Start with the 3 companies whose detail pages came back without job-posting markup on Dec 12 (64 pages), as your note proposed.
- When a second crawl day exists: the first day-over-day counts (new, closed), always with the list of missing companies.
- Log lines: keep `--detail` under 200 characters and write dates as "Dec 12", not in ISO form. The tool trims longer text and redacts ISO dates (`issues/2026-12-12-1717-chief-office-log-tool-privacy-filter-redacts-iso-dates.md`).

## Change log

- 2026-12-12 — initial priorities written when the office was set up (Claude, at Emma's direction).
- 2026-12-12 — chief (AI), daily report: after atlas's note to chief (21 routes gated by one vendor), moved the 3 routes per shift away from that vendor until Emma decides and onto the pages without job-posting markup; put the first Actions crawl review first; added the log-line reminder.
