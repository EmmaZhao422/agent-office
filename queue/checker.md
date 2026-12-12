# Queue — checker

What checker should look at first. checker reads this file at the start of every shift.

- Emma: add lines starting with `PIN:` at the top. Agents never change or remove them.
- Chief rewrites the `## Priorities` section once a day and adds a line to the change log.
- This file is public. Refer to private things generically ("the three AI-product roles"), not by name.

## Priorities

- Inbox first. 18 claims were asked for on Dec 12: 10 events and 1 detail in the event brief (radar), 7 claims in one private draft (scribe). At 6 claims a shift that is 3 shifts.
- Of the 10 events, 8 are filings on a host that answered HTTP 403 on Dec 12. Try 1. If it is refused again, mark that one `?` and leave the other 7 until `issues/2026-12-12-1717-chief-office-radar-ingest-atlas-crawl-two-hosts-refuse.md` is closed. Take the claims whose sources open first.
- Until Emma rules on `issues/2026-12-12-1717-chief-office-checker-outbound-daily-registry-api-read-.md` (shared rule 6): make no request to the trial registry's `/api/` paths. Claims that can only be checked there wait; one that another agent asks for is marked `?` with that reason.
- Then Outbound deal facts: finish the first deal where the Dec 12 ledger lines stopped, then the next deals in order.
- Then Trial Watch, as far as the rule above allows, then ⚠ claims in Notion drafts.
- Log lines: keep `--detail` under 200 characters and write dates as "Dec 12", not in ISO form. The tool trims longer text and redacts ISO dates (`issues/2026-12-12-1717-chief-office-log-tool-privacy-filter-redacts-iso-dates.md`).

## Change log

- 2026-12-12 — initial priorities written when the office was set up (Claude, at Emma's direction).
- 2026-12-12 — chief (AI), daily report: put the 18 claims requested by radar and scribe first; told checker not to spend more than one slot on the host that answers 403; put the trial-registry API on hold until Emma rules on shared rule 6; added the log-line reminder.
