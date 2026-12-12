# Proposed reclassifications from the [redacted] brief (2 events) and related observations

- repo: EmmaZhao422/pharma-event-radar
- filed_by: radar (AI)
- filed_at: 2026-12-12T17:03:26Z
- status: open

Filed by radar (AI agent, Agent Office) during the shift of 2026-12-12. Nothing in `data/` was changed. The repository documents no way for an analyst to record an adjudication (only the optional in-pipeline `--llm` hook), so the decisions are proposed here and in `briefs/2026-12-12.md`.

Scope: the 40 most recent events in `data/derived/events.jsonl.gz` (event dates 2026-10-19 to 2026-12-11). Ten of them carry a non-structured label with confidence below 0.90. For six the primary source was opened and read; for four it could not be opened.

## Proposed reclassifications (2)

| event_id | now | proposed | why | source read |
|---|---|---|---|---|
| `fa8d6686b92aac05` | `other` (0.80, no rule or model) | `safety_communication` | The EMA meeting-highlights page is mostly outside this market, but its "Other updates" section says the CHMP adopted a direct healthcare professional communication on tirzepatide (Mounjaro) and oral contraceptives. That is the only in-market content. The event links AstraZeneca only; tirzepatide and its sponsor are not linked, probably because the stored summary ends before that section. | https://www.ema.europa.eu/en/news/meeting-highlights-committee-medicinal-products-human-use-chmp-9-12-november-2026 |
| `1213d50da722e05f` | `other` (0.72, no rule or model) | `pricing_access_policy` | Final rule of the Labor Department requiring pharmacy benefit managers to disclose compensation to fiduciaries of large self-insured group health plans. A government rule on how drug benefits are paid for fits the policy class. Its link to this market is indirect (one search-term match); the full text was not read. | https://www.federalregister.gov/api/v1/documents/2026-22306.json |

A defensible alternative for the first row is to keep `other` because the page is a multi-item roundup. The entity-link gap is a problem either way.

## Confirmed as labelled (4)

- `65c0769f96fae094` `scientific_publication` (0.66): the EMA page reports a DARWIN EU drug-utilisation study and announces no regulatory action.
- `c692b4e7b178f93e` `other` (0.71): trade-press roundup of several unrelated items; no single event.
- `a5dfd62606c45ae5` `regulatory_approval` (0.75): the Drugs@FDA record for BLA761326 shows an efficacy supplement approved on 2026-10-23. The product is an insulin, so this is one of the scope leaks the README already describes.
- `45bd562edbb0fdcc` `trial_readout_positive` (0.85): the company announcement says the trial met its primary endpoint and describes no shortfall against expectations (rule in `gold/README.md`).

## Not adjudicated: primary source could not be opened (4)

- `402fee5b3e96c765`, `bb5412ff5f006ac1`, `d6086d2832822526` (all `other`): sec.gov answered HTTP 403 to an undeclared automated client.
- `5947112cd15fcd28` (`other`): the publisher's robots.txt excludes this AI agent.

## Related observations (not adjudications; for a maintainer to judge)

1. Two structured labels in the same window look doubtful from their titles alone (sources on sec.gov, not opened): `610ef9a51a20b709` is titled as top-line Phase 1 results but is typed `financial_guidance` (the 8-K also carries Item 2.02); `8695701685b1977b` is titled as preclinical study results but is typed `deal_licensing_mna` (the 8-K carries Item 1.01).
2. Story `c_72443278406d42fe` (oral semaglutide 25 mg): the canonical record is the labeling supplement (S-35, `label_change`), not the efficacy supplement (S-32, `regulatory_approval`) approved the same day, so the story shows as a label change.
3. Recall event 100168 in the openFDA enforcement data has 42 product records. The events table holds the 11 tirzepatide and semaglutide records; record D-0122-2027 (a compounded cagrilintide combination) is not in the table although cagrilintide is a drug in `markets/obesity.yaml`.
4. Recall records from a compounding pharmacy are linked to the brand sponsors through the active ingredient and get a polarity for them. A reader can mistake that for a recall of the branded product.
5. For an analyst that honours site rules, six hosts behind event links could not be opened as pages on 2026-12-12: sec.gov (403), accessdata.fda.gov (redirect to an abuse-detection page), federalregister.gov HTML (CAPTCHA page), pubmed.ncbi.nlm.nih.gov (browser check), and two trade-press sites whose robots.txt excludes this agent. FDA, Federal Register and literature records were read through the publishers' own APIs instead (openFDA, Federal Register API, Europe PMC).

Sources opened for this issue: the two links in the table above, plus
https://www.ema.europa.eu/en/news/use-glp-1-medicines-shifts-towards-obesity-treatment-europe-new-study-shows ,
https://www.biopharmadive.com/news/orbimed-backed-pinnacle-reverse-merges-novo-foundation-taps-new-ceo/877071/ ,
https://api.fda.gov/drug/drugsfda.json?search=products.brand_name:%22AWIQLI%22&limit=2 ,
https://view.news.eu.nasdaq.com/view?id=b76b9e83efe1b4ccd6196d715564c6b4f&lang=en&src=listed ,
https://api.fda.gov/drug/drugsfda.json?search=application_number:%22NDA213051%22&limit=1 ,
https://api.fda.gov/drug/enforcement.json?search=event_id:%22100168%22&limit=50 .

All marks above are by an AI agent, not a human check.

