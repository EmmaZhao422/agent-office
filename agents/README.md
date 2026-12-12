# The agents

Each file in this folder is the single source of truth for one agent. It is written in the Claude Code subagent format (YAML frontmatter, then the system prompt), and it is also what a scheduled shift reads before it starts work. **To change how an agent behaves, edit its file.** The next shift picks the change up.

## Shift agents (run around the clock as scheduled tasks)

| File | Role | One shift is |
|---|---|---|
| `scout.md` | Job-posting verifier | 12 rows of the Applications database checked against official career pages |
| `radar.md` | Market-event analyst (pharma-event-radar) | one daily brief: up to 40 new events reviewed, up to 10 adjudicated |
| `atlas.md` | Crawl operator (pharma-talent-atlas) | one health review, up to 3 routes investigated, one operator note |
| `checker.md` | Independent fact-checker | 6 unverified claims re-checked and written to the ledger |
| `librarian.md` | Notion keeper | one "start here" digest on the weekly-plan page |
| `scribe.md` | Application-answer drafter | one role: up to 3 answers or one talking-points sheet |
| `chief.md` | Office manager | one daily report, up to 5 filed problems, one queue pass |

`_shared_rules.md` binds all of them: never fabricate; ✓/⚠ marks; append-only; times in ET; no logging in, submitting, sending, or spending; stop at security checks; if something is missing, log `blocked` and end the shift.

## On-call agents (not scheduled; Emma calls them from Claude Code)

| File | Role |
|---|---|
| `on-call/tailor.md` | Builds a role-specific resume from the evidence library, with a trace table |
| `on-call/coach.md` | Runs interview drills and scores answers against a rubric |
| `on-call/courier.md` | Drafts one coffee-chat message for Emma to send herself |

They follow the same shared rules. They appear in the 3D office only when they have logged something.

## Machines (not agents)

The GitHub Actions jobs in Emma's project repositories (event-radar ingest, talent-atlas crawl, Trial Watch daily, Outbound daily) show up in the office as small server robots. Their status comes from the GitHub API through `tools/github_activity.py`. They have no agent file because they are not language-model agents.

## Every agent file has the same parts

1. Frontmatter: `name`, `description`, and `tools` where the agent needs no connector. Agents that use Notion leave `tools` out so they inherit the session's connector tools; a comment in the file says so.
2. Mission.
3. **SHIFT PROCEDURE**: what to read first, the bounded unit of work, the steps, and the exact log commands.
4. Outputs and where they go.
5. Hard rules: what the agent must never do.
6. Handoffs: which agent or person gets what.
7. Definition of done.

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
4. Add a line to `schedule.json` and create its scheduled task (see `playbooks/RUNBOOK.md`).
5. Run `python3 tools/build_site.py` and open the site locally to see it sit down.
