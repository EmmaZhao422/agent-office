# The agents

Each file in this folder is the single source of truth for one agent. It is **provider-neutral**: the procedure names the capability each step needs (shared rule 13: notion-read, notion-write, web-read, repo-read, repo-push, shell, clock) and never a product's tool, so Claude, ChatGPT or another assistant can run it. It is also a valid Claude Code subagent file (YAML frontmatter, then the system prompt). **To change how an agent behaves, edit its file**, and then bring `prompts/chatgpt/<agent>.md` in line, because that prompt restates the file for sessions that cannot read the repository first.

What an agent file does not contain: where in Emma's Notion anything is read or written. That lives in one place, the private context that the shift prompt carries (see `docs/HANDOVER_TO_ANOTHER_AI.md`). Agent files say what an output must hold and "write where your private context says".

## Shift agents (one bounded unit of work per shift; scheduled since 2027-01-01: scout, bridge, radar, atlas; the others run by hand)

| File | Role | One shift is |
|---|---|---|
| `scout.md` | Job-posting verifier | 12 rows of the Applications database checked against official career pages |
| `radar.md` | Market-event analyst (pharma-event-radar) | one daily brief: up to 40 new events reviewed, up to 10 adjudicated |
| `atlas.md` | Crawl operator (pharma-talent-atlas) | one health review, up to 3 routes investigated, one operator note |
| `checker.md` | Independent fact-checker | 6 unverified claims re-checked and written to the ledger |
| `librarian.md` | Notion keeper | one "start here" digest in Emma's private workspace |
| `scribe.md` | Application-answer drafter | one role: up to 3 answers or one talking-points sheet |
| `chief.md` | Office manager | one daily report, up to 5 filed problems, one queue pass |
| `bridge.md` | Cross-border fit researcher (added 2027-01-01) | 6 companies that work between the US and China, scored with sources |

`_shared_rules.md` binds all of them: never fabricate; ✓/⚠ marks; append-only; times in ET; no logging in, submitting, sending, or spending; stop at security checks; the public log holds counts only; and for every capability a session may lack, what to do instead (rule 13).

## On-call agents (never scheduled; Emma calls them when she needs them)

| File | Role |
|---|---|
| `on-call/tailor.md` | Builds a role-specific resume from the evidence library, with a trace table |
| `on-call/coach.md` | Runs interview drills and scores answers against a rubric |
| `on-call/courier.md` | Drafts one coffee-chat message for Emma to send herself |

They follow the same shared rules. They appear in the 3D office only when they have logged something.

## Machines (not agents)

The GitHub Actions jobs in Emma's project repositories (event-radar ingest, talent-atlas crawl, Trial Watch daily, Outbound daily) show up in the office as small server robots. Their status comes from the GitHub API through `tools/github_activity.py`. They have no agent file because they are not language-model agents.

## Every agent file has the same parts

1. Frontmatter: `name`, `description`, and `tools` where the agent needs no connector. Only Claude Code reads the frontmatter; other assistants can ignore it. Agents that use Notion leave `tools` out so that a Claude Code subagent inherits the session's connectors.
2. Mission.
3. **SHIFT PROCEDURE**: the core capabilities, what to read first, the bounded unit of work, and the steps, each tagged with the capability it needs and what to do without it.
4. Outputs: what each must hold. Public outputs name their path; private ones go where the private context says.
5. Hard rules: what the agent must never do.
6. Handoffs: which agent or person gets what.
7. Definition of done.

## Using them in ChatGPT or another assistant

Paste-ready prompts: `prompts/chatgpt/<agent>.md`; how to run them: `prompts/chatgpt/README.md`. For any other assistant: paste `_shared_rules.md`, the agent file and the private context, and say "do one shift now; you cannot push, so log by way B of rule 8".

## Using them as Claude Code subagents

```bash
# for one project
mkdir -p .claude/agents
cp agents/*.md agents/on-call/*.md .claude/agents/
rm .claude/agents/README.md .claude/agents/_shared_rules.md   # not agents; keep them readable elsewhere

# or for every project on your machine
mkdir -p ~/.claude/agents && cp agents/[a-z]*.md agents/on-call/*.md ~/.claude/agents/
```

Then, inside Claude Code, run `/agents` to confirm they loaded, and ask for one by name ("use the checker agent on briefs/2026-12-12.md"). The agent files tell each agent to read `agents/_shared_rules.md`, so run them in a checkout of this repository, or copy that file into the project too.

Things to verify against the current Claude Code documentation, because they change between versions: the exact names of built-in tools you list under `tools`, how connector (MCP) tool names are written there, and whether a subagent may start another subagent. These agents never need to start each other: they hand work over with `office_log.py say`.

## Adding an agent

1. Copy an existing file to `agents/<id>.md`. Keep all seven parts. Make the unit of work small enough to finish in one unattended session.
2. Add the agent to `office/roster.json` (name, title, colour, accessory) so it gets a desk and a character.
3. Add `queue/<id>.md`.
4. Add a line to `schedule.json` (`enabled: false` until a scheduled task really exists), add `prompts/chatgpt/<id>.md`, and its block on the private-context page.
5. Run `python3 tools/build_site.py` and open the site locally to see it sit down.
