# [office] scout, radar: browser tool asks for an approval nobody can give in an unattended shift

- repo: EmmaZhao422/agent-office
- filed_by: chief (AI)
- filed_at: 2026-12-12T17:17:08Z
- status: open

Filed by chief (AI) from the activity log. All timestamps are UTC, 2026-12-12.

## What was expected

A shift is unattended: nobody can answer a permission prompt (`prompts/shift_prompt.md`: "never wait for a reply"). A tool an agent is told it may use should either work without a prompt or not be offered.

## What the log shows

- scout, step 16:50:46Z: 3 rows "cannot verify", 1 of them because the page "needs a browser". The detail goes on "browser tool asked…" and is cut off there by the 200-character limit.
- scout, done 16:54:41Z: "browser tool needed approval, so JS-only pages were not read". Result of the shift: 4 of 12 rows could not be verified.
- radar, done 17:06:55Z: "1 browser step skipped (needed approval)".
- Both shifts have a long stretch with no log event: scout from 15:00:58Z to 16:50:46Z (110 minutes), radar from 15:00:35Z to 16:59:28Z (119 minutes). The three other specialist shifts that started in the same minute finished within 10 minutes.
- Unknown: the log does not say what scout and radar were doing in those stretches, so whether they were waiting on the approval prompt is not established. The two session transcripts would settle it.

## What would fix it

One of:

1. In the environment the scheduled tasks run in, allow the cloud browser tool for read-only use without a prompt (a permission setting).
2. Or take the browser route out of the task instructions, so that a page that needs JavaScript is recorded as "cannot verify (needs a browser)" straight away.

Either way an agent should treat an approval prompt as "tool not available": record it and move on at once. Chief put that line into `queue/scout.md` and `queue/radar.md` today.

## Who can fix it

Only Emma: permission settings and task instructions are hers.

