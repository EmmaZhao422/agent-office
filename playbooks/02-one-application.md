# Playbook 2: tailor and check one application

**Goal.** For one role Emma has decided to apply to: a tailored resume, drafted answers, and an independent check of both, ready for her to edit and submit herself.

**Who.** Emma picks the role. scribe (scheduled) drafts answers; tailor (on call) builds the resume; checker verifies; Emma finishes and submits.

| Step | Who | How | Output |
|---|---|---|---|
| 1 | **Emma** | Marks the role's priority in Applications, and adds `PIN: draft for the <generic description> role next` to `queue/scribe.md`. Pastes the application's questions into the role's page if they are only visible after logging in. | A queued role |
| 2 | scout | Next shift | Confirms the posting is still open and records the deadline as written. Scribe skips roles whose latest check says closed. |
| 3 | scribe | Next shift | One sub-page `Scribe draft — <date> (AI, not reviewed)`: up to 3 answers under their limits, built only from the experience archive, with bracketed prompts where only Emma knows the answer. Then `say --to checker`. |
| 4 | **Emma**, with tailor | In Claude Code: "use the tailor agent for <posting>, evidence library at <path>" | `resume.md`, `trace.md` (every bullet → evidence entry), `gaps.md` (requirements with no evidence), all in her private working folder |
| 5 | checker | Next shift, or on call in the same Claude Code session | Compares every factual claim in the draft and the resume with the experience archive and the posting. Records ✓ / ✗ / ? next to the draft in Notion. |
| 6 | **Emma** | | Fills the bracketed prompts, fixes anything marked ✗, rewrites in her own voice, submits the application herself, and updates the row's stage. |
| 7 | librarian | Next digest | Lists "1 draft waiting for you" until the row's stage changes. |

**Rules that matter most here.** Nothing about Emma that is not in the archive. Gaps are stated, not papered over. AI-built portfolio work is described as the archive describes it. Agents never open the application portal.

**Done when.** Emma has submitted, or decided not to. The agents' part is done when the draft carries checker's marks and no ✗ is unaddressed.
