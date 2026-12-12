# Playbooks

How the agents work together. They never talk in real time: each runs its own scheduled shift, leaves notes for the others with `office_log.py say`, and reads its notes with `office_log.py inbox` at the start of the next shift. Emma steers through `queue/<agent>.md`.

| File | Use it when |
|---|---|
| `RUNBOOK.md` | setting up, pausing, or resuming the scheduled tasks; adding an agent; checking what it costs |
| `01-nightly-job-sweep.md` | you want to know how postings get verified and deadlines flagged |
| `02-one-application.md` | you have picked a role and want a tailored resume and checked drafts |
| `03-weekly-market-brief.md` | you want the weekly roll-up from radar's daily briefs |
| `04-morning-hand-off.md` | you want to know what to read first each morning |
| `05-when-an-agent-is-blocked.md` | an agent is pacing under a red "!" |
