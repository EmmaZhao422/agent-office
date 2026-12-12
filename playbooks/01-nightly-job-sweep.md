# Playbook 1: nightly job sweep

**Goal.** By the time Emma wakes up, every tracked posting has been looked at recently, closing deadlines are flagged, and she has one place to read about it.

**Who.** scout → librarian, with checker and chief in support. No one talks in real time: each agent runs its own shift and leaves notes with `office_log.py say`, which the next agent reads with `inbox`.

| Step | Agent | When (see `schedule.json`) | What happens | Leaves behind |
|---|---|---|---|---|
| 1 | scout | every 3 hours | Checks up to 12 Applications rows against the employers' own pages: open or closed, deadline as written, changes. | A dated `Scout checks` line on each row; flags on deadlines within 7 days |
| 2 | scout | same shift | `say --to librarian`: how many deadlines fall within 7 days. `say --to scribe`: how many roles changed or closed. | Two notes in the log (counts only) |
| 3 | checker | its next shift | If scout or Emma queued a posting for an independent look, re-opens the official page and records ✓ / ✗ / ? | Ledger lines; a filed problem for each ✗ |
| 4 | librarian | twice a day | Reads its inbox, the last day of the log, and Applications. Writes the "Start here" digest: due within 7 days, what agents did, what is stuck, what only Emma can do. | One appended digest block on the weekly-plan page |
| 5 | chief | once a day | Counts scout's shifts (expected, done, blocked, unfinished). If scout was blocked twice for the same reason, files a problem and says so under "For Emma". | Daily report; filed problems; queue changes |
| 6 | **Emma** | morning | Reads "Start here". Applies, withdraws, or re-prioritises. | Her own edits in Notion |

**To steer it.** Add a line to `queue/scout.md`, for example `PIN: check the three consulting roles first this week`. Agents never remove `PIN:` lines.

**What it will not do.** Apply, log in, or guess a deadline. A posting behind a login wall is recorded as "cannot verify" and shows up in the digest for Emma to look at.

**Done when.** Every non-closed row has a `Scout checks` line no older than the freshness rule in `agents/scout.md`, and the latest digest lists every deadline within 7 days.
