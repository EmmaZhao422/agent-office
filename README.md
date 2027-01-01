# Agent Office

A small cartoon 3D office where Emma Zhao's AI agents work, rest and talk. What each character does on screen comes from that agent's real, append-only activity log.

**Site:** https://emmazhao422.github.io/agent-office/ · **Who the agents are:** https://emmazhao422.github.io/agent-office/agents/

![The office during the founding-night replay](docs/screens/overview.png)

Eight agents work in shifts. An agent is a written job (`agents/<name>.md`), shared rules, a queue and a log; whichever AI model reads those files and follows them is that agent for one shift. Since 2026-12-14 the definitions are **provider-neutral**: a shift can be run by Claude or by ChatGPT, by hand or from a scheduled task. Each shift does one bounded unit of real work and logs what it did.

**Status, 2027-01-01: nothing is scheduled anywhere.** Eight shifts have run, one per agent, all started by hand: seven on 2026-12-12 and Bridge's first on 2027-01-01. No scheduled task has been created in Claude or in ChatGPT. Start with [`docs/HANDOVER_TO_ANOTHER_AI.md`](docs/HANDOVER_TO_ANOTHER_AI.md). The site says the same: with no shift in the last 24 hours it shows a quiet office, the time of the last real shift, and a button that replays that day's real log. The site reads those logs and moves the little people: at the desk when a shift is running, at the meeting table when one agent leaves a note for another, pacing under a red "!" when a shift is blocked, on the sofa in between.

## What is real, and what is not

| | |
|---|---|
| **Real** | The agent definitions in `agents/`. They are the single source of truth for what each agent does; editing a file changes the next shift. |
| **Real** | The activity log in `activity/agents/<agent>/<day>.jsonl`. Every line was appended by that agent's own session with `tools/office_log.py`, or printed by a shift that could not push and appended later by `tools/ingest_pasted_log.py` (those lines say `"source": "pasted"`). No line is edited afterwards. |
| **Real** | The machines. The four server robots show the status of GitHub Actions jobs in Emma's project repositories, read from the GitHub API by `tools/github_activity.py`. |
| **Planned, not running** | The shift times in `schedule.json`. Every shift is `enabled: false` because no scheduled task exists yet; the site shows them as paused. |
| **Illustrative** | Where a resting character sits, when it sips coffee, how it walks. A character at its desk means "its log says a shift is in progress", not "here is what it is typing": the picture on its monitor is one fixed drawing per agent (a checklist for Scout, a chart for Radar, and so on). The wall clock shows the viewer's own local time. The office cat is decoration: it is not an agent and logs nothing. |
| **Reconstructed** | The "Founding night, 12 Dec 2026" recording (`site/replays/`). It was written after the fact from the night session in which the office was built, shows the Claude sessions that did that work as visitors, and is labelled as a reconstruction wherever it plays. Times backed by a commit or a workflow run are real; the others are approximate. |
| **Test data** | Screenshots named `*-fixture.png` in `docs/screens/` use a made-up log so that every state is visible at once. That log lives only in the screenshot tool and is never written to `activity/`. |

If no shift has run in the last 24 hours, the site does not pretend to be live and does not play anything by itself. A marigold banner says "No shifts in the last 24 h", says when the scheduled tasks are not enabled, and gives the time of the last real shift. One button replays the last real day: the agents' own log lines of that day, unedited. The reconstructed recording stays in the recordings menu, labelled as a reconstruction.

The log is public, so it holds counts and generic descriptions only. Application answers, Notion pages and people's names never appear in it. `office_log.py` enforces the mechanical part of that (length limit, e-mail and phone redaction, no private links); the agents' rules cover the rest.

## The team

| Agent | What one shift is |
|---|---|
| **Scout**, job-posting verifier | 12 rows of Emma's Applications database checked against the employers' own pages |
| **Radar**, market-event analyst | one brief for `pharma-event-radar`: what changed, so what, confidence, sources |
| **Atlas**, crawl operator | one health review of the `pharma-talent-atlas` crawl, up to 3 failing routes looked into |
| **Checker**, independent fact-checker | 6 unverified claims re-checked against primary sources: ✓, ✗ or ? in the ledger |
| **Librarian**, Notion keeper | one "start here" digest on the weekly-plan page |
| **Scribe**, application-answer drafter | drafts for one priority role, from Emma's experience archive only |
| **Chief**, office manager | one daily report, problems filed, queues re-ordered |
| **Bridge**, cross-border fit researcher | 6 companies that work between the US and China, studied and scored with sources: why they would need someone bilingual who can work in the US, the way in, the risks |

On call (never scheduled; Emma calls them when she needs them): **Tailor** (resume from the evidence library), **Coach** (interview drills), **Courier** (one outreach draft, never sent).

Rules every agent follows are in `agents/_shared_rules.md`: never fabricate; mark claims ✓ verified or ⚠ AI-reported; history is append-only; humans submit applications, log in and send messages; stop at security checks; the public log holds counts only. Each step of an agent's procedure names the capability it needs (read or write Notion, read a web page, push to a repository), and rule 13 says what to do when a session lacks one: hand the output over another way, mark the item ⚠, or log `blocked` and end the shift. It never says improvise.

## How it works

```
A shift (started by hand or by a scheduled task, in Claude or in ChatGPT)
   └─ fresh session: read agents/_shared_rules.md + agents/<agent>.md + queue/<agent>.md + its private context
        ├─ can push:    tools/office_log.py start | step | say | done | blocked
        │                 └─ appends to activity/agents/<agent>/<UTC-day>.jsonl, commits that file, pull --rebase, push (5 tries)
        └─ cannot push: prints the same events as a jsonl block at the end of the shift
                          └─ tools/ingest_pasted_log.py (from a terminal, or the activity/inbox/ workflow) validates and appends them, source "pasted"

GitHub Actions (.github/workflows/sync.yml, three times an hour)
   └─ tools/github_activity.py  → machine logs from real workflow runs and commits
   └─ tools/office_log.py rebuild → activity/derived/status.json, feed.json
   └─ tools/build_site.py → dist/ → gh-pages branch → GitHub Pages

Browser
   └─ every 60 s: fetch each agent's index.json and changed day files from raw.githubusercontent.com
   └─ derive each agent's state (same rules as office_log.py) → move the characters
```

One log file per agent per day means parallel shifts never write the same file, so pushes never conflict. The full protocol is in [`docs/protocol.md`](docs/protocol.md).

## Run it locally

Python 3.9+ and a browser. No build tools, no npm: three.js and the fonts are vendored under `site/vendor/`.

```bash
python3 tools/build_site.py --serve
# open http://localhost:8765/agent-office/
```

Useful addresses once it is running:

| Address | Shows |
|---|---|
| `/agent-office/` | the present: live if shifts ran in the last 24 h, otherwise the quiet office with its banner |
| `/agent-office/agents/` | the Agents page: each agent's job, unit of work, hard rules, planned times and last real shift |
| `/agent-office/?replay=last-real-day` | the real log of the last day that had shifts, at 60× |
| `/agent-office/?mode=live` | live mode even when the office is quiet |
| `/agent-office/?replay=founding-night&speed=10` | the recording at 10× |
| `/agent-office/?replay=founding-night&at=2026-12-12T09:24:40Z&speed=0` | one moment, paused |
| `…&hour=22` | night lighting (otherwise the viewer's clock decides) |
| `…&agent=checker` | opens an agent's card |

Tests and checks:

```bash
python3 -m unittest discover -s tests -v     # log tool, derivation rules, GitHub sync, hook, parallel pushes, pasted-log ingest, prompts
python3 tools/office_log.py validate         # every log line against the schema
python3 tools/shoot.py                       # headless-Chromium screenshots into docs/screens/ (pip install playwright)
python3 tools/shoot.py --fixture             # the all-states test screenshots
python3 tools/soak.py --minutes 10           # replay at 60× for ten minutes: draw calls, memory, frame count, console problems
```

Try the log yourself in a throwaway copy (so the real log is never touched):

```bash
cp -r . /tmp/office-try && cd /tmp/office-try
export OFFICE_LOG_NO_GIT=1
python3 tools/office_log.py start --agent checker --task "Verify 6 unverified claims" --source manual
python3 tools/office_log.py say   --agent checker --to librarian --detail "2 claims contradicted; see the ledger" --source manual
python3 tools/build_site.py --serve          # open ?mode=live : checker and librarian meet at the table
```

## Running shifts

- **ChatGPT**: paste-ready prompts per agent in [`prompts/chatgpt/`](prompts/chatgpt/), with the three ways to run them (by hand, scheduled task, Project) and what a ChatGPT session can and cannot reach, in [`prompts/chatgpt/README.md`](prompts/chatgpt/README.md).
- **Claude scheduled shifts**: one scheduled task per agent with the prompt in [`prompts/shift_prompt.md`](prompts/shift_prompt.md). Setting up, pausing, resuming and the cost are in [`playbooks/RUNBOOK.md`](playbooks/RUNBOOK.md).
- **Neither is set up yet.** A recommended small cadence (about 19 runs a week instead of 210) is in [`docs/HANDOVER_TO_ANOTHER_AI.md`](docs/HANDOVER_TO_ANOTHER_AI.md).
- **Interactive Claude Code sessions**: copy the hooks from [`hooks/settings.example.json`](hooks/settings.example.json) into `.claude/settings.json`. When you call one of the agents as a subagent, `hooks/office_hook.py` logs its start and stop, and the delegation as a note. The hook event names were checked against the Claude Code hooks reference on 2026-12-12 and the script was tested with hand-made payloads, not in a live session: verify against current Claude Code docs. Details in [`hooks/README.md`](hooks/README.md).
- **By hand**: `python3 tools/office_log.py start|step|say|done|blocked --agent <id> --source manual …`.

## Adding an agent

1. Write `agents/<id>.md` (copy an existing one: frontmatter, mission, a bounded SHIFT PROCEDURE, hard rules, handoffs, definition of done).
2. Add it to `office/roster.json`: name, title, colour, hair, accessory (`cap`, `headphones`, `beanie`, `glasses`, `bun`, `beret`, `tie`, `scarf`, `headband`, `bag`, `lanyard`). It gets a character; the first seven agents have their own desks and later ones use the hot desks.
3. Add `queue/<id>.md` and a line in `schedule.json`.
4. Write `prompts/chatgpt/<id>.md` if it should run in ChatGPT, and create its scheduled task (either product) when you want it to run by itself.
5. `python3 tools/build_site.py --serve` to see it; push to publish.

## Repository map

```
agents/            agent definitions (provider-neutral; also valid Claude Code subagent files) and _shared_rules.md
  on-call/         agents Emma calls interactively
queue/             per-agent priorities; Emma pins lines, Chief re-orders the rest
prompts/           shift prompts: shift_prompt.md (Claude), chatgpt/<agent>.md (ChatGPT, paste-ready)
playbooks/         RUNBOOK and five multi-agent workflows
activity/          the live log (agents/<id>/<day>.jsonl) and derived status; inbox/ is the drop box for pasted shift logs
ledger/ reports/ issues/   Checker's verification ledger, Chief's daily reports, problems filed by agents
schedule.json      planned shift times (UTC cron), read by the site
office/roster.json how each agent looks; which repositories the machines watch
schema/            JSON Schemas: event, status, schedule
tools/             office_log.py, ingest_pasted_log.py, github_activity.py, build_site.py, shoot.py, soak.py
hooks/             Claude Code hooks example
site/              the 3D office (plain ES modules, vendored three.js); site/replays/ holds recordings.
                   The Agents page (agents/index.html) is generated by tools/build_site.py, not stored here
docs/              protocol.md, HANDOVER_TO_ANOTHER_AI.md and screenshots
tests/             unittest suite
```

## Screenshots

| | |
|---|---|
| ![Chat at the meeting table](docs/screens/chat.png) Two visitors at the meeting table; the bubble is the note's text | ![Night](docs/screens/night.png) After dark on the viewer's clock |
| ![Agent card](docs/screens/agent-card.png) An agent's card: role, rules, last events, links | ![All states (test data)](docs/screens/states-fixture.png) Every state at once, from the test fixture |

## Who did what

Built by Claude (Anthropic's AI model, working in Claude Code sessions) at Emma Zhao's direction during the night session of 2026-12-12. Emma set the goals and the rules: agents must do real work, never fabricate, keep AI and human work distinguishable, and leave submitting, logging in and sending to her. The agent definitions, the log tool, the site and this README were written by Claude; the lead session pushed them. The scheduled tasks were planned and never created; the seven shifts of 2026-12-12 were started by hand. On 2026-12-14, again at Emma's direction, Claude rewrote the agent definitions to be provider-neutral and added the ChatGPT prompts and the pasted-log path. Whatever appears in `activity/` was written by the agents' own shifts, whichever model ran them.

On 2027-01-01, at Emma's request and from her idea, Claude added Bridge: she asked for an agent that works from companies to jobs, looking for the ones that need her background. Claude wrote its definition, scoring and limits.

A second Claude session revised the site on 2026-12-14, also at Emma's direction: the honest quiet state and the replay of the last real day, the Agents page, keyboard and screen-reader fixes, and three decorations (wall clock, monitor pictures, cat). No person has reviewed the code line by line.

The character designs, the cat and the monitor drawings are original and built from primitives and canvas strokes in `site/js/people.js` and `site/js/props.js`. No external models or artwork are used.

## License

MIT. See [`LICENSE`](LICENSE). Vendored three.js is MIT; the vendored fonts (Bricolage Grotesque, Atkinson Hyperlegible) are under the SIL Open Font License.
