"""Tests for tools/ingest_pasted_log.py: a shift log pasted by an AI that could not push.

Every event here is test data, written into a temporary copy of the repo layout, never into activity/.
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
NOW = dt.datetime(2026, 12, 15, 15, 0, tzinfo=UTC)


def line(**kw):
    ev = {"ts": "2026-12-15T14:00:00Z", "agent": "scout", "event": "step", "state": "working",
          "task": "Verify application postings (12 rows)", "detail": "4 of 12 rows checked",
          "talking_to": None, "artifact_url": None, "run_id": "scout-20261215T140000Z-test", "source": "pasted"}
    ev.update(kw)
    return json.dumps(ev, ensure_ascii=False)


def shift(agent="scout", run="scout-20261215T140000Z-test"):
    return "\n".join([
        "```jsonl",
        line(agent=agent, run_id=run, event="start", detail=None, ts="2026-12-15T14:00:00Z"),
        line(agent=agent, run_id=run, ts="2026-12-15T14:10:00Z"),
        line(agent=agent, run_id=run, event="say", state="chatting", talking_to="librarian",
             detail="2 deadlines within 7 days flagged", ts="2026-12-15T14:20:00Z"),
        line(agent=agent, run_id=run, event="done", state="done", detail="12 rows: 9 open, 3 closed", ts="2026-12-15T14:21:00Z"),
        "```", ""])


class IngestTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="office-ingest-"))
        for d in ("tools", "schema", "office"):
            shutil.copytree(REPO / d, self.root / d)
        os.environ["OFFICE_ROOT"] = str(self.root)
        os.environ["OFFICE_LOG_NO_GIT"] = "1"
        sys.path.insert(0, str(self.root / "tools"))
        for m in ("office_log", "ingest_pasted_log"):
            sys.modules.pop(m, None)
        self.ing = importlib.import_module("ingest_pasted_log")
        self.ol = self.ing.ol

    def tearDown(self):
        sys.path.remove(str(self.root / "tools"))
        os.environ.pop("OFFICE_LOG_NO_GIT", None)
        shutil.rmtree(self.root, ignore_errors=True)

    def check(self, text):
        return self.ing.check_block(text, now=NOW)

    def rows(self, agent="scout", day="2026-12-15"):
        f = self.root / "activity" / "agents" / agent / f"{day}.jsonl"
        return [json.loads(x) for x in f.read_text().splitlines()] if f.exists() else []

    def test_schema_and_tool_agree_on_pasted(self):
        schema = json.loads((REPO / "schema" / "event.schema.json").read_text())
        self.assertIn("pasted", schema["properties"]["source"]["enum"])
        self.assertEqual(tuple(schema["properties"]["source"]["enum"]), self.ol.SOURCES)
        self.assertIn("`pasted`", (REPO / "docs" / "protocol.md").read_text())

    def test_good_block_is_appended_as_pasted(self):
        with redirect_stdout(io.StringIO()):
            ok, paths, result = self.ing.ingest_text(shift(), "t", now=NOW)
        self.assertTrue(ok, result)
        rows = self.rows()
        self.assertEqual([r["event"] for r in rows], ["start", "step", "say", "done"])
        self.assertTrue(all(r["source"] == "pasted" for r in rows))
        self.assertTrue(all(r["id"].startswith("pasted:") for r in rows))
        self.assertEqual(rows[0]["ts"], "2026-12-15T14:00:00Z", "the shift's own times are kept")
        for r in rows:
            self.assertEqual(self.ol.validate_event(r), [])
        idx = json.loads((self.root / "activity/agents/scout/index.json").read_text())
        self.assertEqual(idx["days"]["2026-12-15"]["count"], 4)
        with redirect_stdout(io.StringIO()):
            self.assertEqual(self.ol.main(["validate"]), 0)
        # pasted shifts are not counted as live `shift` starts (same rule as site/js/data.js)
        self.assertEqual(self.ol.shifts_last_24h(self.ol.load_events(), NOW), 0)

    def test_second_ingest_adds_nothing(self):
        with redirect_stdout(io.StringIO()):
            self.ing.ingest_text(shift(), "t", now=NOW)
            ok, _, result = self.ing.ingest_text(shift(), "t", now=NOW)
        self.assertTrue(ok)
        self.assertIn("4 already logged", result)
        self.assertEqual(len(self.rows()), 4)

    def test_source_is_forced_and_id_replaced(self):
        evs, errs, notes = self.check(line(event="start", detail=None, source="shift", id="mine"))
        self.assertEqual(errs, [])
        self.assertEqual(evs[0]["source"], "pasted")
        self.assertTrue(evs[0]["id"].startswith("pasted:"))
        self.assertTrue(any("rewritten" in n for n in notes))

    def test_refusals(self):
        bad = {
            "prose": "Here is the log:\n" + line(),
            "machine": line(agent="atlas-crawl"),
            "unknown agent": line(agent="intruder"),
            "note verb": line(event="note", state="resting"),
            "state mismatch": line(event="done", state="working"),
            "say without to": line(event="say", state="chatting"),
            "say to machine": line(event="say", state="chatting", talking_to="radar-ingest"),
            "blocked without reason": line(event="blocked", state="blocked", detail=None),
            "extra field": line(secret="x"),
            "no run id": line(run_id=None),
            "bad ts": line(ts="2026-12-15 14:00"),
            "future": line(ts="2026-12-16T14:00:00Z"),
            "too old": line(ts="2026-10-01T14:00:00Z"),
            "backwards": line(ts="2026-12-15T14:10:00Z") + "\n" + line(ts="2026-12-15T14:00:00Z"),
            "two endings": line(event="done", state="done") + "\n" + line(event="blocked", state="blocked", ts="2026-12-15T14:01:00Z"),
            "mixed clocks": line() + "\n" + line(ts="UNKNOWN"),
            "empty": "```\n```\n",
            "not an object": "[1, 2]",
        }
        for name, text in bad.items():
            evs, errs, _ = self.check(text)
            self.assertTrue(errs, name)
            self.assertEqual(evs, [], name)
        # a refused file writes nothing at all, even when most of its lines are fine
        with redirect_stdout(io.StringIO()):
            ok, paths, _ = self.ing.ingest_text(shift() + line(agent="intruder"), "t", now=NOW)
        self.assertFalse(ok)
        self.assertFalse((self.root / "activity").exists())

    def test_append_only_order_is_kept(self):
        self.ol.log_event("scout", "start", task="A", ts=dt.datetime(2026, 12, 15, 14, 30, tzinfo=UTC), quiet=True)
        evs, errs, _ = self.check(line(ts="2026-12-15T14:00:00Z"))
        self.assertTrue(any("append-only" in e for e in errs))
        evs, errs, _ = self.check(line(ts="2026-12-15T14:31:00Z"))
        self.assertEqual(errs, [])

    def test_privacy_guard_applies(self):
        text = line(detail="ask a.b@example.com or +1 (919) 555-0100 " + "x" * 300,
                    artifact_url="https://www.notion.so/some-private-page")
        with redirect_stdout(io.StringIO()):
            ok, _, _ = self.ing.ingest_text(text, "t", now=NOW)
        self.assertTrue(ok)
        r = self.rows()[0]
        self.assertNotIn("@", r["detail"])
        self.assertNotIn("555", r["detail"])
        self.assertLessEqual(len(r["detail"]), 200)
        self.assertIsNone(r["artifact_url"])

    def test_no_clock_block_is_stamped_and_labelled(self):
        text = "\n".join([line(event="start", detail=None, ts="UNKNOWN"), line(ts="UNKNOWN"),
                          line(event="done", state="done", detail="ok", ts="UNKNOWN")])
        with redirect_stdout(io.StringIO()):
            ok, _, _ = self.ing.ingest_text(text, "t", now=NOW)
        self.assertTrue(ok)
        rows = self.rows()
        self.assertEqual([r["ts"] for r in rows], ["2026-12-15T14:59:58Z", "2026-12-15T14:59:59Z", "2026-12-15T15:00:00Z"])
        self.assertTrue(all(r["id"].startswith("pasted-ingest-time:") for r in rows))
        with redirect_stdout(io.StringIO()):
            ok, _, result = self.ing.ingest_text(text, "t", now=NOW + dt.timedelta(hours=1))
        self.assertIn("3 already logged", result)

    def test_cli_dry_run_and_exit_codes(self):
        ts = (dt.datetime.now(UTC) - dt.timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M:%SZ")
        good = self.root / "good.jsonl"
        good.write_text(line(event="start", detail=None, ts=ts) + "\n")
        bad = self.root / "bad.jsonl"
        bad.write_text(line(agent="intruder", ts=ts) + "\n")
        with redirect_stdout(io.StringIO()):
            self.assertEqual(self.ing.main(["--dry-run", str(good)]), 0)
            self.assertFalse((self.root / "activity").exists(), "dry run writes nothing")
            self.assertEqual(self.ing.main([str(bad)]), 1)
            self.assertEqual(self.ing.main([str(good)]), 0)
        self.assertEqual(len(list((self.root / "activity/agents/scout").glob("*.jsonl"))), 1)


class InboxTests(unittest.TestCase):
    """The workflow path: files added under activity/inbox/ by a push."""

    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="office-inbox-"))
        for d in ("tools", "schema", "office"):
            shutil.copytree(REPO / d, self.root / d)
        (self.root / "activity" / "inbox").mkdir(parents=True)
        (self.root / "activity" / "inbox" / "README.md").write_text("how to use the inbox\n")
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.name", "test")
        self.git("config", "user.email", "test@example.invalid")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "base")
        self.base = self.git("rev-parse", "HEAD").stdout.strip()

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def git(self, *a):
        return subprocess.run(["git", "-C", str(self.root), *a], capture_output=True, text=True, check=True)

    def now_line(self, **kw):
        ts = (dt.datetime.now(UTC) - dt.timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M:%SZ")
        return line(ts=ts, **kw)

    def run_inbox(self, before, after):
        env = dict(os.environ, OFFICE_ROOT=str(self.root))
        env.pop("OFFICE_LOG_NO_GIT", None)
        return subprocess.run([sys.executable, str(self.root / "tools" / "ingest_pasted_log.py"), "--inbox",
                               "--changed-from", before, "--changed-to", after, "--no-push",
                               "--summary", str(self.root / "summary.md")],
                              capture_output=True, text=True, env=env)

    def test_accept_moves_into_the_log_and_reject_is_set_aside(self):
        inbox = self.root / "activity" / "inbox"
        (inbox / "good.jsonl").write_text(self.now_line(event="start", detail=None) + "\n")
        (inbox / "bad.txt").write_text(self.now_line(agent="atlas-crawl") + "\n")
        (inbox / "weird name!.jsonl").write_text(self.now_line() + "\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "paste")
        head = self.git("rev-parse", "HEAD").stdout.strip()
        r = self.run_inbox(self.base, head)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)      # one file was refused
        self.assertFalse((inbox / "good.jsonl").exists())
        day = sorted((self.root / "activity/agents/scout").glob("*.jsonl"))
        self.assertEqual(len(day), 1)
        self.assertEqual(json.loads(day[0].read_text().splitlines()[0])["source"], "pasted")
        self.assertFalse((self.root / "activity/agents/atlas-crawl").exists(), "a machine folder is never written")
        rejected = sorted(p.name for p in (inbox / "rejected").iterdir())
        self.assertEqual(len(rejected), 2)
        self.assertTrue(rejected[0].endswith("-bad.txt") and rejected[1].endswith("-bad.txt.reason.txt"))
        self.assertTrue((inbox / "weird name!.jsonl").exists(), "odd file names are ignored, not processed")
        self.assertTrue((inbox / "README.md").exists())
        self.assertIn("accepted `good.jsonl`", (self.root / "summary.md").read_text())
        # everything the run changed is committed, and nothing else
        status = self.git("status", "--porcelain").stdout
        self.assertNotIn("activity/agents", status)
        self.assertNotIn("rejected", status)
        self.assertIn("office(pasted)", self.git("log", "-1", "--format=%s").stdout)

    def test_only_files_of_this_push_are_read(self):
        inbox = self.root / "activity" / "inbox"
        (inbox / "earlier.jsonl").write_text(self.now_line(event="start", detail=None) + "\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "an earlier push that was not ingested")
        mid = self.git("rev-parse", "HEAD").stdout.strip()
        (inbox / "later.jsonl").write_text(self.now_line(agent="chief", run_id="chief-x", event="start", detail=None,
                                                         task="Daily office report") + "\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "this push")
        head = self.git("rev-parse", "HEAD").stdout.strip()
        r = self.run_inbox(mid, head)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue((inbox / "earlier.jsonl").exists())
        self.assertFalse((self.root / "activity/agents/scout").exists())
        self.assertTrue((self.root / "activity/agents/chief").exists())


if __name__ == "__main__":
    unittest.main()
