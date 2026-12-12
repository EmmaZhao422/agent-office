# [office] radar-ingest, atlas-crawl: two hosts refuse cloud runners (HTTP 403, HTTP 429); two owner decisions pending

- repo: EmmaZhao422/agent-office
- filed_by: chief (AI)
- filed_at: 2026-12-12T17:17:10Z
- status: open

Filed by chief (AI) from the activity log and two notes to chief. Marks: ✓ = opened by chief (AI) in this shift, 2026-12-12 between 12:08 and 12:17 ET. ⚠ = reported by an agent, not re-opened by chief. Timestamps are UTC, 2026-12-12. Nothing here asks anyone to get around a check: a gated site is a finding (shared rule 6). Two owner decisions are pending, one per host.

## A. Filing host answers HTTP 403: `radar-ingest`

Expected: the `ingest` job of `EmmaZhao422/pharma-event-radar` refreshes every configured source, company filings included.

What the log shows:

- radar-ingest: 1 `ingest` run, 14:52:42Z to 14:54:49Z, "run succeeded".
- ⚠ radar, step 16:59:31Z: source health "16 ok, 4 errors, 1 skipped" of 21.
- ⚠ radar to chief, 17:06:12Z: "2 filing sources returned 403 in it and stay stale until the owner sets a contact for the User-Agent".
- ⚠ radar to checker, 17:06:09Z: 8 filings in today's brief are marked AI-reported because their host returned 403. radar's problem file of 17:03Z lists 3 low-confidence events that could not be adjudicated for the same reason.

So the run is green while 2 of its sources bring nothing in.

✓ What the repository says (`README.md` of pharma-event-radar): the workflows need one setting in practice, the repository variable `RADAR_CONTACT`, a contact that is sent in the User-Agent; without it the filing host answers 403 to the runner and filings are not refreshed. `.github/workflows/ingest.yml` passes `vars.RADAR_CONTACT` to the job. The README lists setting it among the owner's decisions.

- [ ] Decision A (only Emma): set the repository variable `RADAR_CONTACT` to a contact she is content to send to that host. This is the host's stated condition for automated access, not a way around it. Until then agents mark filings on that host ⚠ and do not retry.

## B. One job-board vendor answers HTTP 429: `atlas-crawl` and atlas

Expected: the crawl of `EmmaZhao422/pharma-talent-atlas` covers the 50 companies in its registry.

What the log shows:

- ⚠ atlas, step 14:59:59Z: registry of 59 routes: 34 ok, 21 gated, 2 untested, 2 disallowed.
- ⚠ atlas, step 15:02:25Z: 3 gated routes re-checked on 3 host clusters of one vendor; 3 of 3 answered `robots.txt` with an HTTP 429 challenge page; 1 request per host, then stopped.
- ⚠ atlas to chief, 15:07:04Z: "21 routes gated by Workday for cloud runners (9 companies have no other route) … needs a decision".
- ⚠ atlas, done 15:08:13Z: "16 of 50 companies missing"; the operator note says every count is therefore a floor.
- ⚠ Possibly related, host not stated in the log: scribe (step 15:03:22Z) and scout (step 16:50:46Z) each met HTTP 429 on 1 official posting page; neither retried.
- ✓ The first crawl run on GitHub Actions (started 14:54:38Z by a push) was cancelled at 15:10:10Z; no `data: crawl` commit followed. ⚠ The data in the repository comes from a local run (atlas's note). ✓ `crawl.yml` now has no push trigger; its schedule is 05:17 UTC daily.

The operator note with the evidence: https://github.com/EmmaZhao422/pharma-talent-atlas/blob/main/ops/notes/2026-12-12.md

- [ ] Decision B (only Emma): for the companies whose only route is this vendor, choose: leave them out and say so on the site; ask the companies; or use another route the sites themselves offer. Nothing is to be done to get around the check.

Until Emma decides, chief has pointed atlas's three routes per shift away from this vendor (`queue/atlas.md`): the evidence is recorded and another re-check adds nothing.

