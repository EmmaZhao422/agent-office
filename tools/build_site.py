#!/usr/bin/env python3
"""build_site.py - assemble the static site into dist/.

    python3 tools/build_site.py            # build into dist/
    python3 tools/build_site.py --serve    # build, then serve at http://localhost:8765/agent-office/

What it does (standard library only):
  1. copies site/ to dist/
  2. writes dist/data/office.json by merging office/roster.json with each agent's
     definition file (mission, unit of work, hard rules are read from agents/<id>.md)
  3. copies schedule.json, schema/ and activity/ next to the page, so the page has a
     same-origin fallback when raw.githubusercontent.com cannot be reached
  4. writes dist/agents/index.html, a static page that says in plain English what each agent
     does, what it may never do, when it would run, and what its last real shift produced
     (read from agents/*.md, schedule.json and the activity log; nothing on it is typed by hand)
All paths in the output are relative, so it works under any sub-path (GitHub Pages).
"""
from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def _plain(md: str) -> str:
    md = re.sub(r"`([^`]*)`", r"\1", md)
    md = re.sub(r"\*\*([^*]*)\*\*", r"\1", md)
    md = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", md)
    return re.sub(r"\s+", " ", md).strip()


def parse_agent(path: Path) -> dict:
    """Pull the public summary of an agent out of its definition file."""
    out: dict = {}
    if not path.exists():
        return out
    text = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if m:
        for line in m.group(1).splitlines():
            if line.startswith("description:"):
                out["description"] = line.split(":", 1)[1].strip().strip('"')
    sec = lambda name: (re.search(rf"^## {re.escape(name)}\s*\n(.*?)(?=^## |\Z)", text, re.S | re.M) or [None, ""])[1]
    mission = sec("Mission").strip().split("\n\n")[0]
    if mission:
        out["mission"] = _plain(mission)
    unit = re.search(r"^### Unit of work:\s*(.+)$", text, re.M)
    if unit:
        out["unit"] = _plain(unit.group(1))
    rules = [_plain(x) for x in re.findall(r"^- (.+(?:\n  .+)*)", sec("Hard rules"), re.M)]
    if rules:
        out["rules"] = rules
    return out


def build_office() -> dict:
    roster = json.loads((ROOT / "office" / "roster.json").read_text(encoding="utf-8"))
    for group in ("agents", "on_call"):
        for a in roster.get(group, []):
            a.update({k: v for k, v in parse_agent(ROOT / a.get("file", f"agents/{a['id']}.md")).items() if k not in a})
    shared = ROOT / "agents" / "_shared_rules.md"
    office = {
        "built_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "repo": roster.get("repo", "EmmaZhao422/agent-office"),
        "live": {"raw_base": f"https://raw.githubusercontent.com/{roster.get('repo', 'EmmaZhao422/agent-office')}/main/",
                 "poll_seconds": 60},
        "agents": roster.get("agents", []),
        "on_call": roster.get("on_call", []),
        "machines": roster.get("machines", []),
        "guest": roster.get("guest", {}),
        "shared_rules_file": "agents/_shared_rules.md" if shared.exists() else None,
    }
    return office


# ---------------------------------------------------------------- the Agents page

PUBLIC_LINK = re.compile(r"^https://(github\.com/EmmaZhao422/|emmazhao422\.github\.io/)[^\s\"'<>]*$")


def _inline(md: str) -> str:
    """Markdown inline text to HTML: code, bold, links. Everything else is escaped."""
    out = html.escape(md.strip(), quote=False)
    out = re.sub(r"`([^`]+)`", r"<code>\1</code>", out)
    out = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", out)
    out = re.sub(r"\[([^\]]+)\]\((https://[^)\s]+)\)", r'<a href="\2" rel="noopener">\1</a>', out)
    return re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", out)


def _section(text: str, name: str) -> str:
    m = re.search(rf"^## {re.escape(name)}\s*\n(.*?)(?=^## |\Z)", text, re.S | re.M)
    return m.group(1).strip() if m else ""


def _bullets(block: str) -> list[str]:
    """Top-level '- ' items of a Markdown block (continuation lines joined), code fences dropped."""
    block = re.sub(r"```.*?```", "", block, flags=re.S)
    return [re.sub(r"\s+", " ", x).strip() for x in re.findall(r"^- (.+(?:\n  +(?!- ).+)*)", block, re.M)]


def _cron_words(cron: str) -> str:
    f = cron.split()
    if len(f) != 5 or not re.fullmatch(r"\d+", f[0]) or not re.fullmatch(r"[\d,]+", f[1]) or f[2:] != ["*", "*", "*"]:
        return f"cron {cron} (UTC)"
    hours = [int(h) for h in f[1].split(",")]
    times = ", ".join(f"{h:02d}:{int(f[0]):02d}" for h in hours)
    n = len(hours)
    return f"{'once' if n == 1 else 'twice' if n == 2 else str(n) + ' times'} a day, at {times} UTC"


def _when(ts: str) -> str:
    t = dt.datetime.strptime(ts, "%Y-%m-%dT%H:%M:%SZ")
    return f"{t.day} {t.strftime('%b %Y, %H:%M')} UTC"


def agent_profile(a: dict, kind: str, shifts: dict, events: list[dict]) -> str:
    path = ROOT / a.get("file", f"agents/{a['id']}.md")
    text = path.read_text(encoding="utf-8") if path.exists() else ""
    mission = _section(text, "Mission").split("\n\n")[0]
    unit = re.search(r"^### Unit of work:\s*(.+)$", text, re.M)
    outputs, rules, handoffs = _bullets(_section(text, "Outputs")), _bullets(_section(text, "Hard rules")), _bullets(_section(text, "Handoffs"))
    repo = "https://github.com/EmmaZhao422/agent-office"
    esc = html.escape
    parts = [f'<article class="agent" id="{esc(a["id"])}" style="--agent:{esc(a.get("color", "#8b93a1"))}">',
             f'<header><span class="face" aria-hidden="true">{esc(a["name"][0])}</span><div><h2>{esc(a["name"])}</h2>'
             f'<p class="role">{esc(a.get("title", ""))} <span class="kind">{"scheduled shift agent" if kind == "shift" else "on-call agent"}</span></p></div></header>']
    if a.get("helps"):
        parts.append(f'<p class="lead">{esc(a["helps"])}</p>')
    if mission:
        parts.append(f"<h3>Its job</h3><p>{_inline(mission)}</p>")
    if unit:
        parts.append(f"<h3>One shift is exactly this much work</h3><p>{_inline(unit.group(1)[:1].upper() + unit.group(1)[1:])}. When that is done, or when something is missing, the shift ends.</p>")
    # schedule
    sh = shifts.get(a["id"])
    if kind == "shift" and sh:
        state = "This task is enabled." if sh.get("enabled", True) else "<strong>Not enabled:</strong> the scheduled task for this agent has not been created, so it runs only when a shift is started by hand."
        parts.append(f"<h3>When it would run</h3><p>Planned: {esc(_cron_words(sh['cron']))}. {state}</p>")
    elif kind != "shift":
        parts.append("<h3>When it runs</h3><p>Never on a schedule. Emma calls it from Claude Code when she wants this one thing done.</p>")
    if outputs:
        parts.append("<h3>What a shift leaves behind</h3><ul>" + "".join(f"<li>{_inline(x)}</li>" for x in outputs) + "</ul>")
    if rules:
        parts.append("<h3>Hard rules: what it must never do</h3><ul class=\"rules\">" + "".join(f"<li>{_inline(x)}</li>" for x in rules) + "</ul>")
    if handoffs:
        parts.append("<h3>Who it hands things to</h3><ul>" + "".join(f"<li>{_inline(x)}</li>" for x in handoffs) + "</ul>")
    # last real shift, from the log
    mine = [e for e in events if e.get("agent") == a["id"] and e.get("source", "shift") != "github"]
    parts.append("<h3>Its last real shift</h3>")
    ends = [e for e in mine if e.get("event") in ("done", "blocked")]
    if ends:
        end = ends[-1]
        run = [e for e in mine if e.get("run_id") == end.get("run_id")] or [end]
        said = [e for e in run if e.get("event") == "say" and e.get("detail")]
        links = []
        for e in run:
            u = e.get("artifact_url")
            if u and PUBLIC_LINK.match(u) and u not in links:
                links.append(u)
        how = "by hand" if not sh or not sh.get("enabled", True) else "by its scheduled task or by hand"
        parts.append(f'<p class="shift"><span class="st st-{esc(end["event"])}">{"finished" if end["event"] == "done" else "blocked"}</span> '
                     f'{esc(_when(run[0]["ts"]))} to {esc(_when(end["ts"])[-9:])}, started {how}. {len(run)} log lines.</p>')
        if end.get("detail"):
            parts.append(f'<blockquote><p>{esc(end["detail"])}</p><footer>the agent\'s own closing log line</footer></blockquote>')
        if said:
            parts.append("<p>Notes it left for colleagues:</p><ul>" + "".join(
                f'<li>to {esc(str(e.get("talking_to") or "the office"))}: {esc(e["detail"])}</li>' for e in said[-3:]) + "</ul>")
        if links:
            parts.append("<p>Public result" + ("s" if len(links) > 1 else "") + ": " + ", ".join(
                f'<a href="{esc(u)}" rel="noopener">{esc(u.replace("https://github.com/EmmaZhao422/", "").replace("https://", ""))}</a>' for u in links) + "</p>")
        else:
            parts.append("<p class=\"hint\">No public link was logged for this shift (see \"What a shift leaves behind\" for where its result goes). The log lines are its public trace.</p>")
    else:
        parts.append("<p>None yet. This agent has not logged a shift.</p>")
    foot = [f'<a href="{repo}/blob/main/{esc(a.get("file", "agents/" + a["id"] + ".md"))}" rel="noopener">Its full instructions</a>']
    if mine:
        foot.append(f'<a href="{repo}/tree/main/activity/agents/{esc(a["id"])}" rel="noopener">Its raw log</a>')
    foot.append(f'<a href="../?agent={esc(a["id"])}">See it in the office</a>')
    parts.append('<p class="links">' + " ".join(foot) + "</p></article>")
    return "\n".join(parts)


def build_agents_page(office: dict) -> str:
    sys.path.insert(0, str(ROOT / "tools"))
    import office_log  # noqa: E402
    schedule = json.loads((ROOT / "schedule.json").read_text(encoding="utf-8"))
    shifts = {s["agent"]: s for s in schedule.get("shifts", [])}
    events = office_log.load_events()
    esc = html.escape
    starts = [e for e in events if e.get("event") == "start" and e.get("source", "shift") in ("shift", "pasted")]
    days = sorted({e["ts"][:10] for e in starts})
    enabled = [s for s in schedule.get("shifts", []) if s.get("enabled", True)]
    if enabled:
        status = f"{len(enabled)} of {len(shifts)} scheduled tasks are enabled."
    else:
        status = "None of the scheduled tasks is enabled. Every shift in the log so far was started by hand."
    real = (f"{len(starts)} real shift{'s' if len(starts) != 1 else ''} logged so far, on {', '.join(days)} (UTC)." if starts
            else "No shift has been logged yet.")
    shared = (ROOT / "agents" / "_shared_rules.md").read_text(encoding="utf-8") if (ROOT / "agents" / "_shared_rules.md").exists() else ""
    rules_html = ""
    for title, body in re.findall(r"^## (.+?)\n(.*?)(?=^## |\Z)", shared, re.S | re.M):
        items = _bullets(body)
        first = re.sub(r"\s+", " ", re.sub(r"^- .*", "", body, flags=re.M | re.S).strip()) if not items else ""
        intro = body.split("\n- ")[0].strip()
        rules_html += f"<details><summary>{_inline(title)}</summary>" + (f"<p>{_inline(intro)}</p>" if intro and not intro.startswith("- ") else "") + \
            ("<ul>" + "".join(f"<li>{_inline(x)}</li>" for x in items) + "</ul>" if items else (f"<p>{_inline(first)}</p>" if first and not intro else "")) + "</details>\n"
    machines = "".join(f'<li><strong>{esc(m["name"])}</strong>: {esc(m.get("helps", ""))} '
                       f'<a href="https://github.com/{esc(m["repo"])}/actions" rel="noopener">workflow runs</a></li>' for m in office.get("machines", []))
    toc = "".join(f'<li><a href="#{esc(a["id"])}">{esc(a["name"])}</a> <span>{esc(a.get("title", ""))}</span></li>' for a in office["agents"] + office.get("on_call", []))
    body = "\n".join(agent_profile(a, "shift", shifts, events) for a in office["agents"])
    oncall = "\n".join(agent_profile(a, "on-call", shifts, events) for a in office.get("on_call", []))
    note = schedule.get("note", "")
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The agents and their rules | Agent Office</title>
<meta name="description" content="Plain-English profiles of the AI agents in Emma Zhao's Agent Office: the one bounded job each has, its hard rules, its planned schedule, and what its last real shift produced.">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../css/agents.css">
</head>
<body>
<a class="skip" href="#main">Skip to the agents</a>
<header class="top">
  <p class="crumb"><a href="../">Agent Office</a></p>
  <h1>The agents</h1>
  <p class="lead">Each character in the office is one of these: a written job that an AI model (Claude or ChatGPT) takes on for one shift, with a fixed amount of work and a list of things it may never do. This page is generated from the same files the agents read before every shift.</p>
  <div class="status" role="note">
    <p><strong>Where things stand.</strong> {esc(status)} {esc(real)}</p>
    <p class="hint">From <code>schedule.json</code>: {esc(note)}</p>
  </div>
</header>
<main id="main">
<nav class="toc" aria-label="Agents on this page"><ul>{toc}</ul></nav>
<section aria-labelledby="h-how">
  <h2 id="h-how" class="sec">How to read a profile</h2>
  <ul class="plain">
    <li><strong>Bounded.</strong> A shift is one unit of work (for example 12 rows, or 6 claims), then it stops. Nothing runs between shifts.</li>
    <li><strong>Logged.</strong> A shift appends lines to that agent's own public log file. The lines are never edited afterwards; the office scene and this page are drawn from them.</li>
    <li><strong>Limited.</strong> Agents never log in, submit an application, send a message or spend money. Those stay with Emma.</li>
    <li><strong>AI-written.</strong> Everything an agent produces is marked as AI work until a person has checked it.</li>
  </ul>
</section>
<section aria-labelledby="h-shift"><h2 id="h-shift" class="sec">Shift agents</h2>
{body}
</section>
<section aria-labelledby="h-oncall"><h2 id="h-oncall" class="sec">On-call agents</h2>
<p class="secnote">Not scheduled, and not drawn in the office unless they have logged something.</p>
{oncall}
</section>
<section aria-labelledby="h-rules"><h2 id="h-rules" class="sec">Rules that bind every agent</h2>
<p class="secnote">From <a href="https://github.com/{esc(office['repo'])}/blob/main/agents/_shared_rules.md" rel="noopener"><code>agents/_shared_rules.md</code></a>. Only Emma changes them.</p>
{rules_html}</section>
<section aria-labelledby="h-machines"><h2 id="h-machines" class="sec">The machines are not agents</h2>
<p class="secnote">The four server robots in the office are GitHub Actions jobs in Emma's project repositories. They run code on a timer; no language model is involved. Their status is read from the GitHub API.</p>
<ul class="plain">{machines}</ul>
</section>
</main>
<footer class="foot">
  <p>Generated by <code>tools/build_site.py</code> from <code>agents/*.md</code>, <code>schedule.json</code> and the activity log. The agent definitions and this page were written by Claude (AI) at Emma Zhao's direction; the log lines quoted here were written by the agents' own shifts, whichever model ran them.</p>
  <p><a href="../">Back to the office</a> <a href="https://github.com/{esc(office['repo'])}" rel="noopener">Source on GitHub</a></p>
</footer>
</body>
</html>
"""


def build() -> Path:
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT / "site", DIST)
    (DIST / "data").mkdir(exist_ok=True)
    office = build_office()
    (DIST / "data" / "office.json").write_text(json.dumps(office, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (DIST / "agents").mkdir(exist_ok=True)
    (DIST / "agents" / "index.html").write_text(build_agents_page(office), encoding="utf-8")
    shutil.copy(ROOT / "schedule.json", DIST / "schedule.json")
    shutil.copytree(ROOT / "schema", DIST / "schema")
    act = ROOT / "activity"
    if act.exists():
        shutil.copytree(act, DIST / "activity", ignore=shutil.ignore_patterns("_*"))
    (DIST / "activity" / "agents").mkdir(parents=True, exist_ok=True)
    # an empty index for everyone on the roster who has not logged yet, so the page's fallback never 404s
    roster = json.loads((ROOT / "office" / "roster.json").read_text(encoding="utf-8"))
    for a in roster.get("agents", []) + roster.get("machines", []):
        idx = DIST / "activity" / "agents" / a["id"] / "index.json"
        if not idx.exists():
            idx.parent.mkdir(parents=True, exist_ok=True)
            idx.write_text(json.dumps({"agent": a["id"], "days": {}}) + "\n")
    # derived status for the published copy (the live log itself is read from raw.githubusercontent.com)
    sys.path.insert(0, str(ROOT / "tools"))
    import office_log  # noqa: E402
    now = office_log.utcnow()
    evs = office_log.load_events(since=now - dt.timedelta(days=2))
    ids = [a["id"] for a in roster.get("agents", []) + roster.get("machines", [])]
    (DIST / "activity" / "derived").mkdir(parents=True, exist_ok=True)
    (DIST / "activity" / "derived" / "status.json").write_text(json.dumps({
        "generated_at": office_log.iso(now), "note": "Derived. Do not edit by hand.",
        "shifts_last_24h": office_log.shifts_last_24h(evs, now),
        "agents": office_log.derive_status(evs, now, ids)}, indent=1) + "\n")
    (DIST / ".nojekyll").write_text("")
    n = sum(1 for _ in DIST.rglob("*") if _.is_file())
    print(f"built dist/ ({n} files)")
    return DIST


def serve(port: int) -> None:
    """Serve dist/ under /agent-office/, the same sub-path GitHub Pages uses."""
    import http.server
    import socketserver
    import tempfile

    tmp = Path(tempfile.mkdtemp(prefix="agent-office-www-"))
    (tmp / "agent-office").symlink_to(DIST, target_is_directory=True)

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(tmp), **k)

        def log_message(self, *a):  # quiet
            pass

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", port), H) as httpd:
        print(f"serving http://localhost:{port}/agent-office/  (Ctrl-C to stop)")
        httpd.serve_forever()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--serve", action="store_true")
    ap.add_argument("--port", type=int, default=8765)
    args = ap.parse_args()
    build()
    if args.serve:
        try:
            serve(args.port)
        except KeyboardInterrupt:
            sys.exit(0)
