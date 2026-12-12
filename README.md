# Agent Office

A small cartoon 3D office where Emma Zhao's AI agents work, rest and talk. What each character does on screen comes from that agent's real, append-only activity log.

**Site:** https://emmazhao422.github.io/agent-office/

![The office during the founding-night replay](docs/screens/overview.png)

Seven agents run in shifts around the clock as scheduled Claude sessions. Each shift clones this repository, reads its own instructions from `agents/<name>.md`, does one bounded unit of real work, and logs what it did. The site reads those logs and moves the little people: at the desk when a shift is running, at the meeting table when one agent leaves a note for another, pacing under a red "!" when a shift is blocked, on the sofa in between.

## What is real, and what is not

| | |
|---|---|
| **Real** | The agent definitions in `agents/`. They are the single source of truth for what each agent does; editing a file changes the next shift. |
| **Real** | The activity log in `activity/agents/<agent>/<day>.jsonl`. Every line was appended by that agent's own session with `tools/office_log.py`, and is never edited afterwards. |
| **Real** | The machines. The four server robots show the status of GitHub Actions jobs in Emma's project repositories, read from the GitHub API by `tools/github_activity.py`. |
| **Real** | The shift times on each agent's card, computed from `schedule.json`, which is kept in step with the scheduled tasks by hand. |
| **Illustrative** | Where a resting character sits, when it sips coffee, how it walks. A character at its desk means "its log says a shift is in progress", not "here is what it is typing". |
| **Reconstructed** | The "Founding night, 12 Dec 2026" recording (`site/replays/`). It was written after the fact from the night session in which the office was built, shows the Claude sessions that did that work as visitors, and is labelled as a reconstruction wherever it plays. Times backed by a commit or a workflow run are real; the others are approximate. |
| **Test data** | Screenshots named `*-fixture.png` in `docs/screens/` use a made-up log so that every state is visible at once. That log lives only in the screenshot tool and is never written to `activity/`. |

If no shift has run in the last 24 hours, the site says so in a marigold banner ("Demo replay") and plays the recording instead of pretending to be live.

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

On call (not scheduled; Emma calls them from Claude Code): **Tailor** (resume from the evidence library), **Coach** (interview drills), **Courier** (one outreach draft, never sent).

Rules every agent follows are in `agents/_shared_rules.md`: never fabricate; mark claims ✓ verified or ⚠ AI-reported; history is append-only; humans submit applications, log in and send messages; stop at security checks; if something is missing, log `blocked` and end the shift.

## How it works

```
Claude scheduled task (one per agent)
   └─ fresh session: clone → read agents/_shared_rules.md + agents/<agent>.md + queue/<agent>.md
        └─ tools/office_log.py start | step | say | done | blocked
             └─ appends to activity/agents/<agent>/<UTC-day>.jsonl, commits that file, pull --rebase, push (5 tries)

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
| `/agent-office/` | live if shifts ran in the last 24 h, otherwise the demo replay |
| `/agent-office/?mode=live` | live mode even when the office is quiet |
| `/agent-office/?replay=founding-night&speed=10` | the recording at 10× |
| `/agent-office/?replay=founding-night&at=2026-12-12T09:24:40Z&speed=0` | one moment, paused |
| `…&hour=22` | night lighting (otherwise the viewer's clock decides) |
| `…&agent=checker` | opens an agent's card |

Tests and checks:

```bash
python3 -m unittest discover -s tests -v     # log tool, derivation rules, GitHub sync, hook, parallel pushes
python3 tools/office_log.py validate         # every log line against the schema
python3 tools/shoot.py                       # headless-Chromium screenshots into docs/screens/ (pip install playwright)
python3 tools/shoot.py --fixture             # the all-states test screenshots
```

Try the log yourself in a throwaway copy (so the real log is never touched):

```bash
cp -r . /tmp/office-try && cd /tmp/office-try
export OFFICE_LOG_NO_GIT=1
python3 tools/office_log.py start --agent checker --task "Verify 6 unverified claims" --source manual
python3 tools/office_log.py say   --agent checker --to librarian --detail "2 claims contradicted; see the ledger" --source manual
python3 tools/build_site.py --serve          # open ?mode=live : checker and librarian meet at the table
```

## Hooking real Claude Code sessions in

- **Scheduled shifts** (how the office is normally staffed): one Claude scheduled task per agent with the prompt in [`prompts/shift_prompt.md`](prompts/shift_prompt.md). Setting up, pausing, resuming and the quota cost are in [`playbooks/RUNBOOK.md`](playbooks/RUNBOOK.md).
- **Interactive sessions**: copy the hooks from [`hooks/settings.example.json`](hooks/settings.example.json) into `.claude/settings.json`. When you call one of the agents as a subagent, `hooks/office_hook.py` logs its start and stop, and the delegation as a note. The hook event names were checked against the Claude Code hooks reference on 2026-12-12 and the script was tested with hand-made payloads, not in a live session: verify against current Claude Code docs. Details in [`hooks/README.md`](hooks/README.md).
- **By hand**: `python3 tools/office_log.py start|step|say|done|blocked --agent <id> --source manual …`.

## Adding an agent

1. Write `agents/<id>.md` (copy an existing one: frontmatter, mission, a bounded SHIFT PROCEDURE, hard rules, handoffs, definition of done).
2. Add it to `office/roster.json`: name, title, colour, hair, accessory (`cap`, `headphones`, `beanie`, `glasses`, `bun`, `beret`, `tie`, `scarf`, `headband`, `bag`, `lanyard`). It gets a character; the first seven agents have their own desks and later ones use the hot desks.
3. Add `queue/<id>.md` and a line in `schedule.json`.
4. Create its scheduled task from the prompt template.
5. `python3 tools/build_site.py --serve` to see it; push to publish.

## Repository map

```
agents/            agent definitions (Claude Code subagent format) and _shared_rules.md
  on-call/         agents Emma calls interactively
queue/             per-agent priorities; Emma pins lines, Chief re-orders the rest
prompts/           the shift prompt template for scheduled tasks
playbooks/         RUNBOOK and five multi-agent workflows
activity/          the live log (agents/<id>/<day>.jsonl) and derived status; written only by agents and the sync job
ledger/ reports/ issues/   Checker's verification ledger, Chief's daily reports, problems filed by agents
schedule.json      planned shift times (UTC cron), read by the site
office/roster.json how each agent looks; which repositories the machines watch
schema/            JSON Schemas: event, status, schedule
tools/             office_log.py, github_activity.py, build_site.py, shoot.py
hooks/             Claude Code hooks example
site/              the 3D office (plain ES modules, vendored three.js); site/replays/ holds recordings
docs/              protocol.md and screenshots
tests/             unittest suite
```

## Screenshots

| | |
|---|---|
| ![Chat at the meeting table](docs/screens/chat.png) Two visitors at the meeting table; the bubble is the note's text | ![Night](docs/screens/night.png) After dark on the viewer's clock |
| ![Agent card](docs/screens/agent-card.png) An agent's card: role, rules, last events, links | ![All states (test data)](docs/screens/states-fixture.png) Every state at once, from the test fixture |

## Who did what

Built by Claude (Anthropic's AI model, working in Claude Code sessions) at Emma Zhao's direction during the night session of 2026-12-12. Emma set the goals and the rules: agents must do real work, never fabricate, keep AI and human work distinguishable, and leave submitting, logging in and sending to her. The agent definitions, the log tool, the site and this README were written by Claude; the lead session pushed them and set up the scheduled tasks. From then on, whatever appears in `activity/` was written by the agents' own shifts.

The character designs are original and built from primitives in `site/js/people.js`. No external models or artwork are used.

## License

MIT. See [`LICENSE`](LICENSE). Vendored three.js is MIT; the vendored fonts (Bricolage Grotesque, Atkinson Hyperlegible) are under the SIL Open Font License.
