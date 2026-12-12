"""Tests for tools/office_log.py, tools/github_activity.py and hooks/office_hook.py.

    python3 -m unittest discover -s tests -v

Standard library only. Every test works in a temporary copy of the repo layout, never in activity/.
"""
import datetime as dt
import importlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
UTC = dt.timezone.utc


def fresh_root() -> Path:
    tmp = Path(tempfile.mkdtemp(prefix="office-test-"))
    for d in ("tools", "schema", "office", "hooks"):
        shutil.copytree(REPO / d, tmp / d)
    return tmp


def load(root: Path):
    os.environ["OFFICE_ROOT"] = str(root)
    os.environ["OFFICE_LOG_NO_GIT"] = "1"
    sys.path.insert(0, str(root / "tools"))
    for m in ("office_log", "github_activity"):
        sys.modules.pop(m, None)
    return importlib.import_module("office_log")


class LogTests(unittest.TestCase):
    def setUp(self):
        self.root = fresh_root()
        self.ol = load(self.root)

    def tearDown(self):
        sys.path.remove(str(self.root / "tools"))
        shutil.rmtree(self.root, ignore_errors=True)

    def t(self, minutes):
        return dt.datetime(2026, 12, 13, 14, 0, tzinfo=UTC) + dt.timedelta(minutes=minutes)

    def test_shift_roundtrip_and_layout(self):
        ol = self.ol
        ol.log_event("scout", "start", task="Verify application postings (12 rows)", ts=self.t(0), quiet=True)
        ol.log_event("scout", "step", detail="4 of 12 rows checked", ts=self.t(5), quiet=True)
        ev = ol.log_event("scout", "done", detail="12 rows: 9 open", ts=self.t(20), quiet=True)
        f = self.root / "activity" / "agents" / "scout" / "2026-12-13.jsonl"
        rows = [json.loads(x) for x in f.read_text().splitlines()]
        self.assertEqual([r["event"] for r in rows], ["start", "step", "done"])
        self.assertEqual(len({r["run_id"] for r in rows}), 1, "one run id per shift")
        self.assertEqual(rows[1]["task"], rows[0]["task"], "step inherits the task of the open start")
        self.assertEqual(ev["state"], "done")
        idx = json.loads((f.parent / "index.json").read_text())
        self.assertEqual(idx["days"]["2026-12-13"]["count"], 3)
        for r in rows:
            self.assertEqual(ol.validate_event(r), [])

    def test_private_data_is_kept_out(self):
        ol = self.ol
        ev = ol.log_event("scout", "start", task="t", detail="mail a.b@example.com or +1 (919) 555-0100 " + "x" * 300,
                          artifact_url="https://www.notion.so/some-private-page", ts=self.t(0), quiet=True)
        self.assertNotIn("@", ev["detail"])
        self.assertNotIn("555", ev["detail"])
        self.assertLessEqual(len(ev["detail"]), 200)
        self.assertIsNone(ev["artifact_url"])
        ok = ol.log_event("scout", "step", detail="x", artifact_url="https://github.com/EmmaZhao422/agent-office/commit/abc", ts=self.t(1), quiet=True)
        self.assertTrue(ok["artifact_url"].startswith("https://github.com/"))

    def test_bad_input_is_refused(self):
        ol = self.ol
        with self.assertRaises(ValueError):
            ol.log_event("scout", "blocked", ts=self.t(0), quiet=True)            # needs a reason
        with self.assertRaises(ValueError):
            ol.log_event("scout", "say", detail="x", ts=self.t(0), quiet=True)    # needs --to
        with self.assertRaises(ValueError):
            ol.log_event("Bad Name", "start", task="t", ts=self.t(0), quiet=True)
        self.assertTrue(ol.validate_event({"ts": "2026-12-13 14:00", "agent": "scout", "state": "busy", "task": ""}))
        self.assertTrue(ol.validate_event({"ts": "2026-12-13T14:00:00Z", "agent": "scout", "state": "working", "task": "t", "extra": 1}))

    def test_derive_rules(self):
        ol = self.ol
        ol.log_event("scout", "start", task="A", ts=self.t(0), quiet=True)
        ol.log_event("radar", "start", task="B", ts=self.t(0), quiet=True)
        ol.log_event("radar", "done", detail="ok", ts=self.t(10), quiet=True)
        ol.log_event("atlas", "start", task="C", ts=self.t(0), quiet=True)
        ol.log_event("atlas", "blocked", detail="repo missing", ts=self.t(3), quiet=True)
        ol.log_event("checker", "start", task="D", ts=self.t(0), quiet=True)
        ol.log_event("checker", "say", talking_to="librarian", detail="2 claims contradicted", ts=self.t(9), quiet=True)
        evs = ol.load_events()
        st = ol.derive_status(evs, self.t(11), ["scout", "radar", "atlas", "checker", "librarian", "chief"])
        self.assertEqual(st["scout"]["state"], "working")
        self.assertEqual(st["radar"]["state"], "done")
        self.assertEqual(st["atlas"]["state"], "blocked")
        self.assertEqual(st["checker"]["state"], "chatting")
        self.assertEqual(st["checker"]["talking_to"], "librarian")
        self.assertEqual(st["librarian"]["state"], "chatting", "the listener is shown chatting too")
        self.assertTrue(st["librarian"].get("listening"))
        self.assertEqual(st["chief"]["state"], "resting")
        later = ol.derive_status(evs, self.t(50), ["scout", "radar", "atlas", "checker", "librarian"])
        self.assertEqual(later["scout"]["state"], "resting", "a shift with no done stops looking busy after 45 min")
        self.assertEqual(later["radar"]["state"], "resting")
        self.assertEqual(later["atlas"]["state"], "resting")
        self.assertTrue(later["atlas"]["last_shift_blocked"])
        self.assertEqual(later["checker"]["state"], "resting")
        mid = ol.derive_status(evs, self.t(14), ["checker"])
        self.assertEqual(mid["checker"]["state"], "working", "after the chat window the agent is back at work")
        self.assertEqual(ol.shifts_last_24h(evs, self.t(60)), 4)

    def test_inbox_and_validate_cli(self):
        ol = self.ol
        ol.log_event("scout", "start", task="A", ts=ol.utcnow() - dt.timedelta(minutes=5), quiet=True)
        ol.log_event("scout", "say", talking_to="librarian", detail="3 deadlines within 7 days", quiet=True)
        buf = io.StringIO()
        with redirect_stdout(buf):
            self.assertEqual(ol.main(["inbox", "--agent", "librarian"]), 0)
            self.assertEqual(ol.main(["validate"]), 0)
        self.assertIn("3 deadlines within 7 days", buf.getvalue())
        # tampering is caught: reorder two lines
        f = next((self.root / "activity" / "agents" / "scout").glob("*.jsonl"))
        lines = f.read_text().splitlines()
        f.write_text("\n".join(reversed(lines)) + "\n")
        with redirect_stdout(io.StringIO()):
            self.assertEqual(ol.main(["validate"]), 1)

    def test_rebuild_writes_derived_only(self):
        ol = self.ol
        ol.log_event("scout", "start", task="A", quiet=True)
        idx = self.root / "activity" / "agents" / "scout" / "index.json"
        before = idx.read_text()
        out = ol.rebuild()
        status = json.loads(out["status"].read_text())
        self.assertEqual(status["agents"]["scout"]["state"], "working")
        self.assertIn("radar-ingest", status["agents"], "machines from the roster are listed even before their first run")
        self.assertEqual(idx.read_text(), before, "rebuild never rewrites an agent's own files")

    def test_github_activity_offline(self):
        ga = importlib.import_module("github_activity")
        roster = json.loads((self.root / "office" / "roster.json").read_text())
        m = next(x for x in roster["machines"] if x["id"] == "radar-ingest")
        api = json.loads((REPO / "tests" / "fixtures" / "github_api.json").read_text())[m["repo"]]
        evs = ga.events_for(m, api["runs"], api["commits"], dt.datetime(2098, 1, 1, tzinfo=UTC))
        kinds = [(e["verb"], e["id"]) for e in evs]
        self.assertIn(("done", "gh:run:101:end"), kinds)
        self.assertIn(("blocked", "gh:run:102:end"), kinds, "a failed run is a blocked machine")
        self.assertIn(("start", "gh:run:104:start"), kinds)
        self.assertNotIn("gh:run:104:end", [k[1] for k in kinds], "a run in progress has no end yet")
        self.assertFalse([k for k in kinds if ":103:" in k[1]], "GitHub's own Pages deployment is left out")
        note = next(e for e in evs if e["verb"] == "note")
        self.assertEqual(note["detail"], "abcdef1: ingest: daily update")
        self.assertEqual([e["ts"] for e in evs], sorted(e["ts"] for e in evs))
        # writing twice logs nothing twice
        with redirect_stdout(io.StringIO()):
            ga.main(["--from-file", str(REPO / "tests" / "fixtures" / "github_api.json"), "--hours", "9999999"])
            n1 = len(self.ol.load_events("radar-ingest"))
            ga.main(["--from-file", str(REPO / "tests" / "fixtures" / "github_api.json"), "--hours", "9999999"])
        self.assertEqual(n1, 6)
        self.assertEqual(len(self.ol.load_events("radar-ingest")), n1)

    def test_hook_payloads(self):
        hook = self.root / "hooks" / "office_hook.py"
        env = dict(os.environ, OFFICE_ROOT=str(self.root), OFFICE_LOG_NO_GIT="1")

        def run(payload):
            return subprocess.run([sys.executable, str(hook)], input=payload, text=True, env=env, capture_output=True).returncode

        self.assertEqual(run(json.dumps({"hook_event_name": "PreToolUse", "tool_name": "Agent",
                                         "tool_input": {"subagent_type": "checker", "description": "private words", "prompt": "p"}})), 0)
        self.assertEqual(run(json.dumps({"hook_event_name": "SubagentStart", "agent_type": "checker", "agent_id": "a1"})), 0)
        self.assertEqual(run(json.dumps({"hook_event_name": "SubagentStop", "agent_type": "checker", "agent_id": "a1"})), 0)
        self.assertEqual(run(json.dumps({"hook_event_name": "SubagentStart", "agent_type": "Explore"})), 0)
        self.assertEqual(run("not json"), 0, "a broken payload must never fail the session")
        evs = self.ol.load_events()
        self.assertEqual([(e["agent"], e["event"]) for e in evs if e["agent"] == "checker"], [("checker", "start"), ("checker", "done")])
        say = next(e for e in evs if e["event"] == "say")
        self.assertEqual((say["agent"], say["talking_to"], say["source"]), ("lead", "checker", "hook"))
        self.assertNotIn("private", say["detail"], "the delegation text is not logged by default")
        self.assertFalse([e for e in evs if e["agent"] == "explore"], "subagents that are not on the roster are ignored")


class GitTests(unittest.TestCase):
    """Four clones log in parallel and push to one remote: nothing is lost."""

    def test_parallel_pushes(self):
        if not shutil.which("git"):
            self.skipTest("git not available")
        tmp = Path(tempfile.mkdtemp(prefix="office-git-"))
        try:
            g = lambda *a, cwd=None: subprocess.run(["git", *a], cwd=cwd, capture_output=True, text=True, check=True)
            g("init", "-q", "--bare", "-b", "main", str(tmp / "remote.git"))
            seed = fresh_root()
            g("init", "-q", "-b", "main", cwd=seed)
            g("add", "-A", cwd=seed)
            g("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", "init", cwd=seed)
            g("remote", "add", "origin", str(tmp / "remote.git"), cwd=seed)
            g("push", "-q", "origin", "HEAD:main", cwd=seed)
            agents = ["scout", "radar", "atlas", "checker"]
            procs = []
            for a in agents:
                c = tmp / f"clone-{a}"
                g("clone", "-q", "--depth", "1", f"file://{tmp / 'remote.git'}", str(c))
                env = {k: v for k, v in os.environ.items() if k not in ("OFFICE_LOG_NO_GIT", "OFFICE_ROOT")}
                script = (f"import sys; sys.path.insert(0, 'tools'); import office_log as o\n"
                          f"o.log_event('{a}', 'start', task='Parallel test', quiet=True)\n"
                          f"o.log_event('{a}', 'step', detail='halfway', quiet=True)\n"
                          f"o.log_event('{a}', 'done', detail='finished', quiet=True)\n")
                procs.append(subprocess.Popen([sys.executable, "-c", script], cwd=c, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
            for p in procs:
                self.assertEqual(p.wait(timeout=180), 0)
            final = tmp / "final"
            g("clone", "-q", str(tmp / "remote.git"), str(final))
            for a in agents:
                files = list((final / "activity" / "agents" / a).glob("*.jsonl"))
                self.assertEqual(len(files), 1)
                self.assertEqual(len(files[0].read_text().splitlines()), 3, f"{a}: all three events reached the remote")
            shutil.rmtree(seed, ignore_errors=True)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
