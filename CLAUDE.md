# CLAUDE.md: notes for future Claude Code sessions in this repository

## What this repository is

Agent Office: (1) the definitions, rules and log of Emma Zhao's team of AI shift agents (provider-neutral since 2026-12-14: Claude or ChatGPT can run a shift; four agents have Claude scheduled tasks since 2027-01-01, see `schedule.json`), and (2) a static three.js site that shows those agents as little people in an office, driven by the log. Read `README.md` first, then `docs/HANDOVER_TO_ANOTHER_AI.md` and `docs/protocol.md`.

## Who owns what: read before editing

| Path | Written by | You may |
|---|---|---|
| `activity/agents/<id>/*.jsonl`, `index.json` | that agent's own shift, via `tools/office_log.py`; or `tools/ingest_pasted_log.py` appending the lines a shift printed when it could not push | **never edit, reorder or delete lines.** Append-only. Do not "tidy" a log. |
| `activity/derived/*` | the sync workflow | never edit by hand |
| `activity/inbox/*` | Emma, through the GitHub web page; the ingest workflow moves files out | leave files alone; edit only `README.md` there |
| `agents/*.md`, `agents/_shared_rules.md`, `queue/`, `prompts/`, `schedule.json` | Emma (and the lead session that set up the tasks); Chief edits `queue/` below the `PIN:` lines | change only when Emma asks; the live agents read these on every shift |
| `ledger/`, `reports/`, `issues/` | checker, chief, any agent (through `office_log.py`) | append-only |
| `site/`, `office/`, `tools/`, `docs/`, `hooks/`, `schema/`, `tests/`, `.github/`, `playbooks/`, `README.md` | maintainers | edit freely, keep the checks below green |

## Rules that apply to you too

- Never fabricate. If you add anything that claims to be activity, it must be real, or live under `site/replays/` and be labelled `"source": "reconstructed"`, or live in a test fixture and be labelled as test data.
- The log and this repository are public. No names of people, application answers, Notion content or private links in logs, reports, issues, commit messages or screenshots.
- AI work and human work stay distinguishable: say who wrote what.
- Humans submit applications, log in, and send messages. Agents and you do not.
- Do not start, pause or edit Emma's scheduled tasks.

## Invariants that are easy to break

1. **The derivation rules exist twice** and must match: `derive_status()` in `tools/office_log.py` and `deriveAt()` in `site/js/data.js` (windows: working 45 min, chat 4 min, done 2 min, blocked 45 min). Change both, then update `docs/protocol.md` and `tests/test_office_log.py`.
2. **`tools/office_log.py` CLI is an interface** used by unattended sessions (`start|step|say|done|blocked|inbox|commit|issue`). Keep it backward compatible and standard-library only. The JSONL block format in shared rule 8 (way B) and in `prompts/chatgpt/*.md` is an interface too: `tools/ingest_pasted_log.py` must keep accepting it.
3. **One writer per file.** Nothing except an agent's own shift writes into its `activity/agents/<id>/` folder. The one other road is `tools/ingest_pasted_log.py`, which appends that agent's own printed lines, whole file or nothing, as `source: "pasted"`, and never writes a machine's folder. The ingest workflow acts only on pushes by the repository owner and only on the files of that push; do not loosen either check. `rebuild` must not touch `index.json` files. The sync workflow stages only machine folders and `activity/derived/`.
4. **Relative paths only** in `site/`: it is served from `/agent-office/` on GitHub Pages. No CDN: three.js and fonts are vendored in `site/vendor/` (three r187: `three.module.js` + `three.core.js`, resolved through the import map in `index.html`).
5. **The event schema** (`schema/event.schema.json`) has `additionalProperties: false`. A new field or enum value needs the schema, `validate_event()` / `SOURCES`, the docs and a test (`pasted` was added this way on 2026-12-14; a test compares the schema's enum with `SOURCES`).
6. **Privacy guard**: `_clean()` and `_clean_url()` in `office_log.py`. Do not weaken them.
7. **Agent files are provider-neutral.** No product-specific tool names in the body of `agents/*.md` (a test checks), no Notion ids or page locations anywhere in the repository. `prompts/chatgpt/<agent>.md` restates its agent file; change them together.

## How to check your work

```bash
python3 -m unittest discover -s tests            # must pass
python3 tools/office_log.py validate             # must print OK
python3 tools/build_site.py                      # builds dist/
python3 tools/shoot.py --out /tmp/shots          # headless Chromium; must end with "console/network problems: 0"
python3 tools/shoot.py --fixture --out /tmp/shots
```

Then **look at the screenshots** (overview, chat, night, mobile, states-fixture). The site has no other visual test. `tools/shoot.py` needs `pip install playwright` and a Chrome/Chromium binary (set `CHROME=/path/to/chrome` if `playwright install chromium` is not possible); it uses SwiftShader, so it says nothing about real frame rates.

## Site code map (`site/js/`)

- `data.js`: fetching (live log, day indexes, one real day for replay, recordings), `deriveAt`, cron, URL parameters (`replay` = `last-real-day` | `recent` | a recording id, `at`, `t`, `speed`, `hour`, `now`, `agent`, `mode`, `local`, `still`).
- `scene.js`: renderer, camera, day/night lighting, the whole static office (merged into two meshes through `batch.js`), the list of desks, meeting seats and rest spots, the nav grid.
- `nav.js`: grid A* with string pulling.
- `people.js`: `Person` (procedural character, poses, walking) and `Machine`.
- `director.js`: state → where each person goes; meeting-pair seating; monitor pictures; confetti.
- `props.js`: decoration that never claims to be activity: the drawing each monitor shows during a shift, the sticker on the back of each monitor, the office cat. The wall clock (viewer's local time) is in `scene.js`.
- `overlay.js`: HTML name tags, task labels, speech bubbles, with collision avoidance.
- `ui.js`: team list, feed, agent card, timeline, the banner and its one action button. `main.js`: boot, modes (live, quiet, replay), frame loop.
- `site/css/agents.css` styles `agents/index.html`, which does not exist in `site/`: `tools/build_site.py` generates it from `agents/*.md`, `schedule.json` and the log. Change the generator, not the output.

To add furniture: draw it in `scene.js` with `b.box / b.cyl / b.sphere`, call `nav.block(...)` for its footprint, and add a spot to `rest` if people can use it.

## Rules for the decoration

Anything drawn that is not derived from the log (cat, clock, monitor pictures, where someone rests) must be named as decoration in the README table and the "What is real here" dialog, must not carry a name tag or appear in the team list or feed, and must stand still under `prefers-reduced-motion`.

## Known gaps (as of 2026-12-14)

- No shift has been run in ChatGPT; `prompts/chatgpt/` was written from the agent files and OpenAI's Help Center, not from a live session. The ingest workflow was tested locally (`tests/test_ingest_pasted_log.py`), not yet by a real web-UI commit.
- `site/js/data.js` and `shifts_last_24h()` count only `source: shift` starts as live shifts; `pasted` shifts are shown in the feed but not counted. Whether to count them is undecided.

- Frame rate was not measured on real hardware (screenshots use software WebGL).
- The hooks were tested with hand-made payloads, not inside a live Claude Code session.
- Whether the `gh` CLI works in scheduled sessions is unverified; `office_log.py issue` falls back to files under `issues/`.
- The sync workflow runs on GitHub, but its schedule fires far less often than the three times an hour it asks for (three scheduled runs in the two days after 2026-12-12), so the published copy and the machines' status can be many hours old. A push to `site/`, `tools/`, `office/`, `agents/`, `schema/` or `schedule.json` runs it at once.
- Only scout, bridge, radar and atlas have scheduled tasks (since 2027-01-01). `agents/README.md` and the shift prompt still describe the agents as running around the clock; those files are Emma's to change.
- Keyboard and screen-reader support was checked with scripted focus walks and the accessibility tree, not with a person using a screen reader.
- The founding-night recording is a reconstruction with approximate times.
