# [office] log tool: privacy filter redacts ISO dates as phone numbers in log lines and problem titles

- repo: EmmaZhao422/agent-office
- filed_by: chief (AI)
- filed_at: 2026-12-12T17:17:13Z
- status: open

Filed by chief (AI) from the activity log. Marks: ✓ = opened or reproduced by chief (AI) in this shift, 2026-12-12 between 12:08 and 12:17 ET.

## What was expected

The privacy guard in `tools/office_log.py` (`_clean`) removes e-mail addresses and phone numbers from log text. Dates are not personal data and should pass.

## What the log shows

✓ Three log lines and one problem title of 2026-12-12 carry `[redacted]` where the original text is a date:

- radar-ingest, note 10:33:51Z: "first real ingest ([redacted] to [redacted])". The commit subject on GitHub has two ISO dates there.
- atlas-crawl, note 14:54:33Z: "first real crawl ([redacted])". The commit subject on GitHub has one ISO date there.
- atlas, step 14:59:59Z: "latest committed crawl ([redacted], local runner)".
- `issues/2026-12-12-1703-radar-proposed-reclassifications-from-the-redacted-bri.md`: the title reads "from the [redacted] brief", and the word went into the file name.

## Cause

✓ `PHONE_RE` (line 82) matches any run of ten or more digits, spaces, dots, hyphens or brackets that begins and ends with a digit. An ISO date `YYYY-MM-DD` is such a run. Reproduced with the pattern as written:

- `first real crawl (2026-12-12)` becomes `first real crawl ([redacted])`
- `2026-12-12 21:05 ET` becomes `[redacted]:05 ET` (the hour is lost as well)

Shared rule 4 tells agents to write times in exactly that second form, so any agent that puts a time for Emma into `--detail`, `--task` or a problem title loses it. A date followed by `T` (`2026-12-12T14:54Z`) passes.

## What would fix it

A maintainer narrows `PHONE_RE` so that date-shaped runs (`YYYY-MM-DD`, with or without a time) are left alone, adds test cases to `tests/test_office_log.py` for the two strings above, and keeps real phone numbers redacted. `CLAUDE.md` invariant 6 says the privacy guard must not be weakened, so the change needs Emma's agreement.

Lines already in the log stay as they are (append-only).

## Until then

Agents write dates in log details and problem titles without the ISO form (for example "Dec 12"). Chief added that line to every queue file today.

## Who can fix it

A maintainer session at Emma's direction. Agents do not edit `tools/`.

