# Running the agents in ChatGPT

The seven agents are provider-neutral (`agents/*.md` name capabilities, not tools). This folder holds one paste-ready shift instruction per agent for ChatGPT, and this page says how to run them and how the log gets back into the repository.

**最短路径（第一次，手动跑一班）**

1. 在 ChatGPT 里连上 Notion（Settings > Plugins > Notion > Connect）。
2. 打开 [`librarian.md`](librarian.md)，复制代码块里的全部内容。
3. 把那一行 `<<PRIVATE CONTEXT — paste from Notion>>` 换成 Notion 私有上下文页里 librarian 那一段。
4. 发给 ChatGPT。它要写 Notion 时会问你，点同意。
5. 结尾它会给：三行中文小结 + 一个 `jsonl` 代码块。想让 3D 办公室显示这一班，就把代码块贴进 GitHub 的 `activity/inbox/`（见下面 "Getting the log into the repository"）。不贴也行，活已经干完了。

Everything below was checked against OpenAI's Help Center on **2026-12-14**. Each claim carries its source; what could not be confirmed there is marked **unverified — check before relying**. Product pages change: the dates the articles showed are in the source list at the end.

## What a ChatGPT session can and cannot do for a shift

| Capability (shared rule 13) | In ChatGPT | Source |
|---|---|---|
| notion-read | Yes, with the Notion app connected: it searches and reads the pages the connected Notion account may access. | [S3] |
| notion-write | Maybe. The Help Center says ChatGPT "may be able to" create or update Notion pages, depending on the app or plugin, account permissions, workspace settings and required approvals. Whether it can insert a line at the top of a database row's page, or change a select property, is **unverified — check before relying**: try it once, attended. | [S3] |
| web-read | Yes in an ordinary chat (search and page reading). Whether its reader shows career pages that need JavaScript is **unverified — check before relying**; a page it cannot render is "cannot verify", as for any agent. | [S1] mentions web searches as steps a task takes |
| repo-read | Yes for this public repository through its public pages and raw files. The GitHub app adds on-demand reading of repositories you authorize. | [S5] |
| repo-push | **No.** The GitHub app in ChatGPT is read-only; OpenAI points to Codex for generating, editing and pushing code. So a ChatGPT shift prints its log and files, and they are ingested afterwards. | [S5] |
| shell | Not assumed. The prompts never need one. Running `tools/office_log.py` from Codex is possible in principle and **unverified — check before relying**. | [S5], [S7] |
| clock | **Unverified — check before relying.** The prompts tell the model to read a real clock and otherwise to write `"ts":"UNKNOWN"`, which the ingest tool stamps and labels. | — |
| "agent mode" | Gone. The Help Center says ChatGPT agent mode is no longer available; you describe the task in the message box (in Work, if you see separate Chat and Work tabs), and ChatGPT can use a cloud browser on supported websites if you have access. The agents' rules do not change: no logging in, no submitting, no getting past a gate with a browser. | [S7] |

Privacy, before connecting Notion: on personal plans (Free, Go, Plus, Pro) OpenAI may use information accessed from connected apps to train its models if the setting "Improve the model for everyone" is on [S2]. Emma's Notion holds application answers and personal details: decide that setting first.

## Way 1: paste by hand, one shift (attended)

This is the way to start. It needs no setup beyond the Notion connection, and you are there to approve Notion writes.

1. Connect Notion once: **Settings > Plugins**, select **Notion**, **Connect**, sign in, and authorize the workspace and pages the agents need [S3]. The private-context checklist in [`docs/HANDOVER_TO_ANOTHER_AI.md`](../../docs/HANDOVER_TO_ANOTHER_AI.md) lists those pages by title.
2. Open the agent's file here (for example [`scout.md`](scout.md)) and copy the whole block.
3. Replace the line `<<PRIVATE CONTEXT — paste from Notion>>` with that agent's block from your private-context page.
4. Start a new chat and send it. If you see separate Chat and Work tabs, use Work for agents that browse or write (scout, radar, atlas) [S7].
5. When ChatGPT asks to read or change something in Notion, read the request, then approve it [S2]. It never needs a password, a code, or permission to submit or send anything; if it asks for one, say no.
6. Read the three-line summary. Paste part (c), if there is one, into Notion yourself. Handle part (b) and (d) as below.

## Way 2: a ChatGPT scheduled task (unattended)

What the Help Center says about scheduled tasks [S1]:

- **Creating one.** On the web, open **Scheduled** in the sidebar and select **New task**; enter what ChatGPT should do and when. You can also ask for a task in a conversation.
- **How many, how often.** Active tasks: 3 on Free and Go, 5 on Plus, 10 on Business and Edu, 15 on Pro and Enterprise. Free: one-time, or recurring at most once a day, in flexible windows (morning, afternoon, night). Paid plans: up to once an hour at a chosen time; a run may start up to five minutes before or after, and can be delayed.
- **Seven agents do not fit in five tasks.** On Plus, schedule at most five and run the rest by hand. The cadence in `docs/HANDOVER_TO_ANOTHER_AI.md` uses five.
- **Connected apps.** Scheduled tasks "can use supported apps, including Gmail, Slack, and GitHub". Notion is not named. Whether a scheduled run can use the Notion app is **unverified — check before relying**.
- **Approvals.** An action that sends a message or changes external data may require approval, and then **the task pauses until you review it**. This is the same failure the office had on 2026-12-12 (a prompt nobody could answer). The prompts tell the model not to wait and to print what it could not write; whether the product pauses anyway is **unverified — check before relying**.
- **Permissions that reduce prompts.** Per connected account you can choose Always ask, Allow read-only tools, Allow low-risk tools, or (for an individual app or account, marked as elevated risk) Allow all tools: **Settings > Plugins >** the app **> Permission** [S4]. "Allow read-only tools" for Notion is the cautious choice; with it every Notion write still asks, so unattended runs will leave their Notion output in part (c) of the reply.
- **Not supported.** Voice chats, GPTs, locked chats. A task created in a project cannot access files uploaded to or stored in that project. Whether such a task follows the project's instructions is **unverified — check before relying**; the prompts here are self-contained for that reason.
- **Cost.** A completed scheduled task can use your plan's allowance or credits even when it posts no update.
- **Housekeeping.** Deleting the chat a task belongs to pauses the task; a task may also pause when it is inactive or needs action. Long-running tasks move to a new chat when the conversation gets too long. Do not share a task link: anyone who opens it can read the full instructions, which would include your private context.
- **Length.** The prompts are about 11,000 characters each plus the private context. Whether the task form accepts that much is **unverified — check before relying**. If it does not: send the prompt in a normal chat and ask ChatGPT there to "run this as a scheduled task every day at 8:00", which the Help Center describes as the second way to create a task.

Steps:

1. Run the agent once by hand (way 1) and make sure the result is right. Do not schedule a prompt you have not seen work.
2. **Scheduled > New task.** Paste the block with the private context filled in. Choose the time (the cadence table in `docs/HANDOVER_TO_ANOTHER_AI.md`). Name it `office: <agent>`.
3. In **Settings > Notifications** choose push, e-mail, or both for task results [S1].
4. After the first scheduled run, open it and check three things: did it reach Notion; did it stop on an approval; does the `jsonl` block have real times.
5. If you want the site's "next shift" times to be true, set that agent's line in `schedule.json` (cron in UTC, `"enabled": true`). The file informs the site; it starts nothing.

## Way 3: a ChatGPT Project with the shared rules as instructions

Use this when you want to talk to an agent rather than run a fixed shift ("Scout, look at these three rows"), or to keep all shifts of one agent in one place.

- **Custom GPTs are not an option any more.** The Help Center says custom GPTs are retiring across all plans (standard retirement 2026-12-11) and that new GPT creation and publishing are not available on personal accounts [S6]. OpenAI's stated replacement is plugins with skills; personal Skills are described as generally available to Business, Enterprise, Healthcare and Edu users [S8], so whether a personal plan can build one is **unverified — check before relying**. Use a Project.
- **Projects** keep chats, files and instructions together. Project instructions apply only inside the project and override your global custom instructions. Connected apps work in project chats. File limits: 5 per project on Free, 25 on Go and Plus, 40 on Edu, Pro, Business and Enterprise [S9].

Steps:

1. On the web, hover over **Projects** in the sidebar, select **+** (New project), name it `Agent Office`, **Create project** [S9].
2. Open the project, **••• > Project settings**, and paste into **Instructions**: the text of [`agents/_shared_rules.md`](../../agents/_shared_rules.md), then one line: "The agent definitions are attached as files. When I name an agent, follow that file exactly, for one shift." If the field refuses the length (limit **unverified**), paste sections 1 to 7 and 13 and attach the whole file instead.
3. Add as project files: the seven `agents/<agent>.md` files and `agents/_shared_rules.md` (8 of the 25 files Plus allows).
4. Do **not** put the private context in a shared project. In a private project you may add it as a file; anyone you later share the project with would see it [S9].
5. Start a chat in the project: "Run one scout shift. Private context: <paste>." The reply ends with the same parts (a) to (d).
6. A scheduled task created inside the project cannot read the project's files [S1], so scheduled shifts still use the self-contained prompts of way 2.

## Getting the log into the repository

A ChatGPT shift ends with a `jsonl` code block. It is the shift's own log, in the format of `schema/event.schema.json`, with `"source":"pasted"`. Three ways to put it in the office, from least to most effort for you:

**A. Leave it in Notion.** When the model can write to Notion it appends the block under 「待入库的值班记录」 on the Agent Office page. The next session that has a shell and push access (a Claude Code session, Codex, you at a terminal) commits everything waiting there with `tools/ingest_pasted_log.py` and writes 「已入库」 under each block.

**B. GitHub in the browser.**

1. Read the block. The repository is public: counts and generic words only. If you see a company, a role, a person or a Notion title in it, do not paste it; tell the model to redo the block.
2. Open <https://github.com/EmmaZhao422/agent-office/tree/main/activity/inbox>, **Add file > Create new file**.
3. Name: `<agent>-<date>-<time>.jsonl`, for example `scout-2026-12-15-0910.jsonl`.
4. Paste the block (the ``` lines may stay), **Commit changes** to `main`.
5. The workflow "Ingest pasted shift logs" validates it. Accepted: the lines appear in `activity/agents/<agent>/` and the inbox file is removed. Refused: the file moves to `activity/inbox/rejected/` with a `.reason.txt`, and the run is marked failed on the Actions tab (GitHub notifies you if your Actions notifications are on). Only pushes made by the repository owner are ingested.

**C. A terminal.**

```bash
git clone https://github.com/EmmaZhao422/agent-office && cd agent-office
pbpaste > /tmp/shift.jsonl                                   # or save the block to a file any other way
python3 tools/ingest_pasted_log.py --dry-run /tmp/shift.jsonl
python3 tools/ingest_pasted_log.py /tmp/shift.jsonl          # appends, commits, pushes
```

Part (d) of a reply (a brief, an operator note, a report, ledger lines, a problem to file) is a file for a repository. Nothing ingests those automatically: commit them yourself with the path given, or hand the reply to a session that can push. Until then the shift's `done` line says "not yet committed", which is the truth.

What you will see on the site: a pasted shift moves the character when its times are recent, and shows up in the feed with a `pasted` label. The banner's "N shifts in the last 24 h" counts only shifts that logged for themselves.

## Sources

Read on 2026-12-14 from help.openai.com; "updated" is what each article displayed that day.

- [S1] Scheduled tasks in ChatGPT — <https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt> (updated 3 days earlier)
- [S2] Connected apps in ChatGPT — <https://help.openai.com/en/articles/11487775-connected-apps-in-chatgpt> (updated 3 days earlier)
- [S3] Notion app and setup in ChatGPT — <https://help.openai.com/en/articles/12532955-notion-app-and-setup-in-chatgpt> (updated 13 days earlier)
- [S4] Managing app permissions in ChatGPT — <https://help.openai.com/en/articles/20001495-managing-app-permissions-in-chatgpt> (updated 12 days earlier)
- [S5] Connecting GitHub to ChatGPT — <https://help.openai.com/en/articles/11145903-connecting-github-to-chatgpt> (updated 8 days earlier)
- [S6] Creating a GPT — <https://help.openai.com/en/articles/8554397-creating-a-custom-gpt> (updated 17 hours earlier)
- [S7] ChatGPT Work and Codex — <https://help.openai.com/en/articles/20001275-chatgpt-work-and-codex> (updated 9 hours earlier; the former "ChatGPT agent" article address now shows this page)
- [S8] Plugins in ChatGPT — <https://help.openai.com/en/articles/20001256-plugins-in-chatgpt> (updated 2 days earlier)
- [S9] Projects in ChatGPT — <https://help.openai.com/en/articles/10169521-projects-in-chatgpt> (updated 4 days earlier)

Not checked at all: which plan Emma's ChatGPT account is on; anything about pricing; any behaviour in a live ChatGPT session. No ChatGPT session was run to write this page, and no scheduled task was created anywhere.
