# Playbook 4: morning hand-off

**Goal.** Emma spends five minutes, not fifty, finding out what happened overnight and what needs her.

**Who.** chief → librarian → Emma.

| Step | Who | When (UTC, from `schedule.json`) | What happens |
|---|---|---|---|
| 1 | chief | once a day (04:15 UTC, late evening ET, as set on 2026-12-12) | Reads every agent's log for the last 24 hours and compares it with the schedule. Writes `reports/daily/<date>.md`: shifts expected / done / blocked / unfinished, machine failures, verification counts, problems filed, queue changes, and a "For Emma" list. |
| 2 | librarian | twice a day (00:40 and 12:40 UTC, so 19:40 and 07:40 ET in winter) | Reads its inbox, the log since its last digest, chief's report, and Applications. Appends "Start here — <time ET>" to the weekly-plan page. |
| 3 | **Emma** | when she starts her day | Opens the weekly-plan page and reads the top block. |

**What Emma does with it, in order.**

1. **Due within 7 days.** Apply, or decide not to. Postings marked ⚠ or "cannot verify" deserve a look at the official page first.
2. **Only you can do these.** Each line is a human-only action an agent recorded: submit, confirm a fact about herself, connect a tool, approve a priority.
3. **Stuck.** A blocked agent states what was missing. Most are fixed by connecting a tool to the scheduled task's environment or by pausing the agent (see `RUNBOOK.md`).
4. **Skim the rest**, or open the office site and click an agent to see its last ten events.

**If the digest is missing.** The librarian was blocked or its task did not run. Open the site: the banner shows how many shifts ran in the last 24 hours, and the librarian's card shows its last event and the reason if it was blocked.

**Done when.** Emma has ticked or dismissed every item under "Only you can do these".
