# Handover: picking up Agent Office with another AI

Written 2026-12-14 by Claude (AI), at Emma Zhao's direction, when she decided the seven agents should be usable from ChatGPT as well as Claude. It is for whichever assistant, or person, opens this repository next.

**Added 2027-01-01 (Claude):** there is now an eighth shift agent, `bridge` (cross-border fit researcher). It reads Emma's profile, a company list and the Applications database, and writes one row per company and one row per new fitting posting, where its block on the private-context page says. Where this document says seven, it describes the office as it was on 2026-12-14.

## What Agent Office is

Two things in one public repository:

1. **A team of seven AI "shift" agents** that look after Emma's internship search and her portfolio projects. An agent is not a program. It is a written job description (`agents/<id>.md`), a set of rules every agent obeys (`agents/_shared_rules.md`), a priority list (`queue/<id>.md`), and a log. Any capable assistant that reads those files and follows them *is* that agent for one shift.
2. **A small 3D office website** (<https://emmazhao422.github.io/agent-office/>) that reads the log and shows each agent at a desk, at the meeting table, pacing under a red "!", or on the sofa.

| Agent | One shift is | Works on |
|---|---|---|
| scout | 12 rows of the Applications database checked against employers' own pages | Notion (private) |
| scribe | drafts for one priority role, from the experience archive only | Notion (private) |
| librarian | one "start here" digest | this repository's log → Notion (private) |
| checker | 6 unverified claims re-checked against primary sources | `ledger/` here, public project repositories, private drafts |
| radar | one market-event brief | `EmmaZhao422/pharma-event-radar` |
| atlas | one crawl-health review and operator note | `EmmaZhao422/pharma-talent-atlas` |
| chief | one office report, problems filed, queues re-ordered | `reports/`, `issues/`, `queue/` here |

## What is real today (2026-12-14)

Stated plainly, so that nobody builds on something that does not exist:

- **Seven shifts have ever run**: one per agent, all on 2026-12-12, all started by hand in Claude sessions. Their logs are in `activity/agents/<id>/2026-12-12.jsonl`; chief's account of that day is `reports/daily/2026-12-12.md`.
- **Scheduled tasks:** none existed until 2027-01-01. Since 2027-01-01 four agents run as Claude scheduled tasks: scout (every second day), bridge (Tue, Fri), radar (Mon), atlas (Thu). The other four run by hand. Nothing is scheduled in ChatGPT. `schedule.json` carries the real times.
- **Nothing has run since 2026-12-12.** The site therefore plays its reconstructed "founding night" recording under a banner that says so.
- **No ChatGPT shift has run yet.** The ChatGPT prompts in `prompts/chatgpt/` were written from the agent files and from OpenAI's Help Center; they have not been tried in a live ChatGPT session.
- **Real outputs of that one day**: 6 lines in `ledger/verification/2026-12.jsonl`, one brief in pharma-event-radar, one operator note in pharma-talent-atlas, one daily report, 6 problem files under `issues/` (all still `status: open`), and private results in Emma's Notion.
- **Open decisions that only Emma can make** are listed at the end of `reports/daily/2026-12-12.md` (for example: whether a publisher's data API may be read when its robots.txt disallows the path; what to do about hosts that refuse cloud machines).

What that first day taught, and what was changed because of it on 2026-12-14:

| Problem on 2026-12-12 | Now |
|---|---|
| A browser tool asked for an approval nobody could give; two shifts sat idle for about two hours | Shared rule 12: in an unattended shift a tool that may wait for approval is treated as a missing capability. Rule 13 says what to do without each capability. |
| A job-board vendor and a filing host refused scripted requests (429, 403) | Unchanged on purpose: a gate is a finding. Rule 13 adds that a more capable tool (a browser, an agent mode) is never used to get past a gate that refused a plain request. |
| Agent files and the private task instructions named different output places | Private output locations now live in one place, the private context. Agent files say what an output must contain and "write where your private context says". |
| `gh` was unavailable, so issues became files | Still so; rule 9 also covers sessions with no shell at all (print the problem, to be filed later). |
| The agents assumed Claude's tools | Agent files name capabilities (notion-read, notion-write, web-read, repo-read, repo-push, shell, clock). A session that cannot push prints its log; `tools/ingest_pasted_log.py` and the `activity/inbox/` workflow take it in, marked `pasted`. |

## Pick up one agent's work in 10 minutes

You are an assistant (or a person) who has never seen this before.

1. **Minute 0–2. Read the rules.** `agents/_shared_rules.md`, all of it. The five that matter most: never fabricate; mark claims ✓ (source opened this shift) or ⚠ (everything else); append-only; no logging in, submitting, sending or spending; stop at security checks. The log and the repository are public: counts only.
2. **Minute 2–5. Read your agent file.** `agents/<id>.md`: mission, the bounded unit of work, the steps (each tagged with the capability it needs), hard rules, definition of done.
3. **Minute 5–6. Read your queue and inbox.** `queue/<id>.md` (lines starting `PIN:` are Emma's), and the `say` events addressed to you in the last two days of `activity/agents/*/`.
4. **Minute 6–7. Get the private context** for your agent from Emma (she pastes it from her private Notion page; the checklist below says what it should contain). scout, scribe and librarian cannot work without it. Never write any of it into this repository.
5. **Minute 7–8. Check what you can actually do** by trying a harmless read of each: Notion, a public web page, this repository, a clock. Rule 13 says what to do for each one you lack. If your agent's core capability is missing, the right outcome is one `blocked` event with the exact reason.
6. **Minute 8–10. Start.** Log `start`, do exactly one unit of work, log three to eight `step`s with counts, end with one `done` or `blocked`.
   - With a shell and push access: `python3 tools/office_log.py start --agent <id> --task "…"` and so on (rule 8, way A).
   - Without: keep the events and print them at the end as a `jsonl` block (rule 8, way B).

Shortcuts that already exist:

- **ChatGPT**: `prompts/chatgpt/<id>.md` is steps 1 to 6 folded into one paste-ready message. How to run it by hand, on a schedule, or in a Project: `prompts/chatgpt/README.md`.
- **Claude**: `prompts/shift_prompt.md` (a session that clones, logs and pushes by itself), or the files in `agents/` used as Claude Code subagents (`agents/README.md`).
- **Any other assistant**: paste `agents/_shared_rules.md`, then `agents/<id>.md`, then the private context, then "Do one shift now. You cannot push: log by way B."

## Private-context checklist

The private context is a block of text per agent, kept on one private page in Emma's Notion and pasted into the shift prompt. It is the single place that says where in Notion an agent reads and writes, in which language, and in what format. Pages are listed here **by title only**; ids and links stay in Notion.

Every block starts with the same lines: who Emma is and what she is applying for; that Notion is the source of truth; that everything written for her in Notion is in Chinese, short and plain; times in Eastern Time; append only; ✓ and ⚠ always marked as an AI's check, never as Emma's; the final summary in Chinese.

| Agent | Pages it needs (by title) | What the block must say |
|---|---|---|
| scout | the Applications database 「Applications｜Emma 求职投递」 | the property names; which row states scout checks and which it never touches; the exact form of a check line and where on the row's page it goes; which properties it may change and to what; what counts as an earlier check; what to flag in the line (for example a required transcript) |
| scribe | 「经历与项目档案｜写简历、面试故事的素材库」 (the only source of facts about Emma); 「Emma 职业方向与进展｜AI 共享知识库」, section 「申请固定信息与简历用法」; the Applications database; 「Scribe 草稿箱」; the earlier draft pages to skip | which roles are candidates and in what order; where a draft goes and how it is titled; Emma's writing rules; the one-line pointer left on the role's row |
| librarian | 「Agent Office｜7 个轮班 agent」, heading 「每日摘要（Librarian 追加在这个标题下面，新的在上）」; the Applications database | the digest's language, headings and maximum length; which row states count for deadlines |
| checker | the private ledger page (results go under its heading 「核对结果」); the list of private drafts that carry ⚠ marks; the Outbound project page | the line format for private results; the order of drafts; what is already known and need not be reported again |
| radar | 「Pharma Event Radar｜减重药市场事件情报｜项目说明与日志」, heading 「Radar 简报（agent 追加在这个标题下面，新的在上）」 | length and language of the summary; that the full brief lives in the public repository |
| atlas | 「Pharma Talent Atlas｜前 50 药企招聘数据库｜项目说明与日志」, heading 「Atlas 巡检摘要（agent 追加在这个标题下面，新的在上）」 | length and language of the summary; the known gating of one job-board vendor |
| chief | 「Agent Office｜7 个轮班 agent」, heading 「更新记录」 | one line per report: date, shifts done and blocked per agent, link to the report |
| all, when they cannot push | 「Agent Office｜7 个轮班 agent」, heading 「待入库的值班记录」 | that the printed `jsonl` block is appended there unchanged, with one line above it naming the agent and the date, until a session with push access commits it and writes 「已入库」 below |

Before the first shift in a new assistant, check on that page:

- [ ] the heading 「待入库的值班记录」 exists on the Agent Office page;
- [ ] each block names every page its agent writes to (an output with no location on file is printed for Emma instead of written);
- [ ] nothing in a block names a tool of one particular product as the only way to do a step;
- [ ] the "last updated by" value an agent may set matches the assistant that will run it;
- [ ] the Notion connection of that assistant can see every page listed above.

## A minimal cadence for one person

The original plan (30 sessions a day) was sized for a schedule that never existed. For one person who reads the results herself, this is enough:

| Agent | How often | Why | Scheduled or by hand |
|---|---|---|---|
| scout | daily | deadlines move; 12 rows a day covers the rows inside 14 days | scheduled |
| librarian | daily, after scout | the one thing Emma reads each morning | scheduled |
| checker | twice a week | the pile of ⚠ claims grows slowly | scheduled |
| radar | twice a week | the ingest job runs by itself; a brief is only useful when events have accumulated | scheduled |
| chief | weekly | with a handful of shifts a day, a weekly report catches what is stuck | scheduled |
| atlas | weekly, or after a crawl run | crawl health changes when the crawl runs, not daily | by hand |
| scribe | on demand | only when a role is next in line and Emma will actually edit the draft that week | by hand |

That is **about 19 scheduled runs a week plus 1 or 2 by hand**, against 210 a week in the original plan. It uses five scheduled tasks, which is the limit OpenAI's Help Center gives for a ChatGPT Plus account (15 on Pro; see `prompts/chatgpt/README.md` for the source). Whether the task form offers "twice a week" directly is unverified; two tasks or a daily task that does nothing on other days would both waste the limit, so check the form before deciding.

Honest cost note:

- **Money and quota.** There is no per-shift figure to quote. Every run is a full assistant session that reads several pages and writes; it draws on the subscription's allowance in Claude and in ChatGPT alike, and OpenAI states that a scheduled task uses allowance even when it posts nothing. Nobody has measured a shift's cost in either product. Start with scout and librarian only, look at the usage page after three days, then add the others.
- **Emma's time.** This is the larger cost. Reading the digest: about 2 minutes a day. With an assistant that cannot push, putting a shift's log into the repository is 1 to 2 minutes per shift through the GitHub web page; it is optional, and it only affects what the 3D office shows. With an assistant that must ask before writing to Notion, an unattended shift leaves its Notion output in the chat for her to paste, or pauses until she approves. If that happens every day, running that agent by hand at a fixed time is less work than scheduling it.
- **What is lost by slowing down.** Scout at once a day instead of eight times cannot catch a posting that closes within hours. Checker twice a week clears roughly 12 claims a week. Those are the trade-offs; nothing else in the office depends on frequency.
- **What not to do.** Do not schedule all seven because the list has seven names. A shift whose output nobody reads still costs allowance and still adds ⚠ lines that someone has to clear.

## How to enable it

Since 2027-01-01 four agents run as Claude scheduled tasks: scout (every second day), bridge (Tue, Fri), radar (Mon), atlas (Thu). Either product, or both, can run the same agents; do not schedule one agent in two places.

- **Under ChatGPT**: `prompts/chatgpt/README.md`. First shift by hand, then a scheduled task per agent.
- **Under Claude**: `playbooks/RUNBOOK.md`. One scheduled task per agent with `prompts/shift_prompt.md`; those sessions can clone, log and push by themselves.
- **Both at once**: fine, as long as one agent is not scheduled in two places for the same hour. The log does not care who ran a shift; `source` says how the line arrived (`shift` or `pasted`).

Whichever you choose, set the matching lines in `schedule.json` (`enabled: true`, cron in UTC) so the site's "next shift" is true, and keep everything else `false`.

## Where things are

| You want | Look in |
|---|---|
| the rules | `agents/_shared_rules.md` |
| one agent's job | `agents/<id>.md` |
| the log format and how the site reads it | `docs/protocol.md` |
| a paste-ready ChatGPT shift | `prompts/chatgpt/<id>.md` |
| the Claude scheduled-task prompt | `prompts/shift_prompt.md` |
| setting up, pausing, costs | `playbooks/RUNBOOK.md` |
| taking in a pasted log | `tools/ingest_pasted_log.py`, `activity/inbox/README.md` |
| what happened on the one real day | `reports/daily/2026-12-12.md`, `issues/` |
| notes for maintainers of the code | `CLAUDE.md` |

## Who wrote what

The agent definitions, rules, tools and this document were written by Claude (AI) at Emma's direction. The seven shifts of 2026-12-12 were run by Claude sessions. From here on, a line in the log says which agent wrote it and how it arrived, not which company's model ran the shift; if that matters for a piece of work, the agent says so in what it writes ("✓ … scout (AI, ChatGPT)").
