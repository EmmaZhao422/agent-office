# Playbook 3: weekly market brief

**Goal.** One page a week that Emma can show as evidence of pharma market-event analysis: what changed, so what, how confident, with sources, built from the daily briefs rather than from memory.

**Who.** The ingest machine → radar → checker → Emma.

| Step | Who | When | What happens | Output |
|---|---|---|---|---|
| 1 | Ingest bot (GitHub Actions) | On its own schedule in `pharma-event-radar` | Ingests and classifies new events. Its run status shows on the machine in the office. | New data in the repository |
| 2 | radar | Four shifts a day | Reviews up to 40 new events, adjudicates up to 10 low-confidence classifications against primary sources, writes the daily brief. | `briefs/…` in `pharma-event-radar`; an appended entry in Notion |
| 3 | checker | Its shifts | Samples claims from the week's briefs (queue: `queue/checker.md`), re-opens the primary sources, records ✓ / ✗ / ?. | Ledger lines; a filed problem per ✗ |
| 4 | **Emma** | Once a week | Adds `PIN: this shift, also write the weekly roll-up from this week's daily briefs` to `queue/radar.md`. | A queued roll-up |
| 5 | radar | Next shift | Writes the roll-up from the daily briefs only: the five to eight events that mattered, each with its ✓ / ⚠ mark and checker's result if there is one, and a "what we got wrong this week" section listing every ✗. | The weekly brief, labelled as written by radar (AI) |
| 6 | **Emma** | | Reads it, edits the "so what" into her own view, removes the PIN, and decides whether it goes in her weekly plan or portfolio. | Her version |

**Rules that matter most here.** "So what" is analysis and is worded as analysis. No investment advice. FAERS counts are reports, not causation. A number that was not read in a source that shift does not appear.

**Done when.** The roll-up exists, every item in it carries a mark and a primary source link, and every ✗ from the week is listed in it.
