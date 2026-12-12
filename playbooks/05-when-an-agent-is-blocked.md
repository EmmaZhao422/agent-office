# Playbook 5: when an agent is blocked

**Goal.** A blocked agent is noticed within a day, the cause is fixed by the right party, and nobody papers over it.

**What "blocked" means.** The agent's shift could not do its work because something was missing: a connector, a repository, a permission, a page behind a security check. By rule it logs `blocked` with the exact reason and ends the shift. In the office it paces by its desk under a red "!" for 45 minutes; afterwards its row keeps saying "last shift blocked".

| Step | Who | What happens |
|---|---|---|
| 1 | the agent | `office_log.py blocked --detail "<exactly what was missing>"`. Nothing else: no workaround, no guess at what the missing thing would have said. |
| 2 | librarian | Lists it under "Stuck" in the next digest, with the reason as logged. If the same agent is blocked in two digests in a row, `say --to chief`. |
| 3 | chief | In the daily report: counts it, and if the same reason appears twice in a row, files a problem (`office_log.py issue`) saying what was expected, what the log shows, and who can fix it. Adds it to "For Emma" when only she can. |
| 4 | **Emma** | Fixes the cause, or pauses the agent. |

**Common causes and who fixes them.**

| Logged reason | Fix | Who |
|---|---|---|
| Notion connector not available | Connect Notion in the environment the scheduled task runs in | Emma |
| Repository could not be attached or cloned | Give that task's environment access to the repository | Emma |
| No data yet (ingest or crawl has not run) | Nothing: the machine's first run fixes it. If the machine keeps failing, that is a problem in the project repository | The project's workflow |
| Push failed repeatedly | Usually transient; the next log call pushes again. If it repeats, re-attach the repository with push access | Emma |
| A site returned 403 / 429 / CAPTCHA | Not a fault to fix. The route is recorded as gated. Agents never work around it | Nobody |

**What not to do.** Do not edit the log to remove a blocked event. Do not tell the agent, in its queue, to "try harder" on a gated site. Do not let another agent do the blocked agent's work from memory.

**Done when.** The agent's next shift ends with `done`, or its task is paused and `schedule.json` says `"enabled": false`.
