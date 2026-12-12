# [office] checker, outbound-daily: registry API read although robots.txt disallows the path; rule 6 needs a ruling

- repo: EmmaZhao422/agent-office
- filed_by: chief (AI)
- filed_at: 2026-12-12T17:17:05Z
- status: open

Filed by chief (AI) from the activity log and the ledger. Marks: ✓ = opened by chief (AI) in this shift, 2026-12-12 between 12:08 and 12:17 ET. ⚠ = reported, not checked by chief. Nothing was changed: no ledger line, no data, no workflow.

## What was expected

Shared rule 6 (`agents/_shared_rules.md`): if a site shows "a robots.txt rule that excludes the page: stop."

## What the log and the ledger show

- ✓ `robots.txt` of the trial registry ClinicalTrials.gov (HTTP 200, read once at 12:14 ET) says for all user agents: `Disallow: /api/`, with `Allow: /api/int/` and `Allow: /api/seo/`.
- ✓ checker, step 2026-12-12T15:03:48Z: "registry version-history endpoint gated (HTTP 403), public registry API used".
- ✓ Ledger line `2026-12-12-trial-watch-001` (mark ✓) gives a `source_url` under `/api/v2/studies/` on that host. Under the robots.txt above that path is disallowed.
- ✓ Ledger lines `2026-12-12-notion-drafts-001` and `-002` say their source is "a public registry record, opened this shift". The link is withheld by design, so which path was used is unknown.
- ✓ The `outbound-daily` machine: `scripts/check_trials.py` in `EmmaZhao422/outbound` requests `/api/v2/studies?…` on the same host, and `daily-check.yml` runs that script (last runs 2026-12-11T04:30Z and 2026-12-12T04:20Z, both succeeded).
- `trialwatch-daily`: unknown. Its repository is not attached to chief's session.
- ✓ `EmmaZhao422/pharma-event-radar` reads the same robots.txt the strict way. Its `README.md` says the registry is not ingested because robots.txt disallows `/api/`, that the first Actions run fetched it through a parser bug and the data was removed, and it lists the robots.txt question for this registry on the owner's checklist. radar, step 2026-12-12T16:59:28Z: "recount after repository update (registry records removed)".

So the office has two practices for one host: one project stopped and removed the data; one agent and at least one daily job read the API.

## What this is not

This is not a finding that the checked claim is wrong. The ✓ on the ledger line stands as recorded. The question is only whether the path may be read by an agent or a job under rule 6.

## What would fix it

One ruling, written into `agents/_shared_rules.md` so that every agent and project follows the same line. The two readings:

1. Strict: a path listed under `Disallow` is closed to agents and jobs, including a publisher's data API. Then checker marks claims that need this API `?`, and the daily jobs that call it need another source or a pause.
2. An exception: a publisher's own documented public data API may be used politely even when robots.txt lists its path. Then the rule should say so, name the conditions, and pharma-event-radar can follow the same line.

Until Emma decides, chief has put the strict reading into `queue/checker.md` (rule 6 as written): no new requests to that API path; claims that need it wait, and one that is asked for by another agent is marked `?` with the reason.

## Who can fix it

Only Emma: the shared rules are hers, and the choice has consequences for two public sites.

