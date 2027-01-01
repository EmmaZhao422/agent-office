"""Agent files stay provider-neutral and the ChatGPT prompts stay paste-ready and private-free.

    python3 -m unittest discover -s tests -v
"""
import datetime as dt
import importlib
import json
import os
import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
AGENTS = ("scout", "radar", "atlas", "checker", "librarian", "scribe", "chief", "bridge")
SLOT = "<<PRIVATE CONTEXT — paste from Notion>>"
# names of one product's tools; they belong in a product's prompt or in frontmatter, not in a procedure
VENDOR_TOOLS = re.compile(r"mcp__|ToolSearch|WebFetch|WebSearch|add_repo|insert_content|remote-browser|notion-(fetch|search|update)")
NOTION_ID = re.compile(r"\b[0-9a-f]{32}\b|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|collection://|notion\.so/")
CAPS = ("notion-read", "notion-write", "web-read", "repo-read", "repo-push")


def body(path: Path) -> tuple[dict, str]:
    text = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    assert m, f"{path.name}: no frontmatter"
    fm = {}
    for line in m.group(1).splitlines():
        if line.strip() and not line.startswith("#") and ":" in line:
            k, v = line.split(":", 1)
            fm[k.strip()] = v.strip()
    return fm, text[m.end():]


class AgentFileTests(unittest.TestCase):
    def test_still_valid_subagent_files(self):
        for a in AGENTS:
            fm, text = body(REPO / "agents" / f"{a}.md")
            self.assertEqual(fm.get("name"), a)
            self.assertGreater(len(fm.get("description", "")), 40, a)
            for heading in ("## Mission", "## SHIFT PROCEDURE", "### Unit of work:", "## Hard rules", "## Handoffs", "## Definition of done"):
                self.assertIn(heading, text, f"{a}: {heading}")

    def test_no_vendor_tool_names_in_procedures(self):
        for a in AGENTS:
            _, text = body(REPO / "agents" / f"{a}.md")
            self.assertIsNone(VENDOR_TOOLS.search(text), f"{a}: {VENDOR_TOOLS.search(text)}")
        rules = (REPO / "agents" / "_shared_rules.md").read_text(encoding="utf-8")
        self.assertIsNone(VENDOR_TOOLS.search(rules))

    def test_steps_name_capabilities_and_rule_13_defines_them(self):
        rules = (REPO / "agents" / "_shared_rules.md").read_text(encoding="utf-8")
        for cap in CAPS + ("shell", "clock"):
            self.assertIn(f"**{cap}**", rules, f"rule 13 must define {cap}")
        for a in AGENTS:
            _, text = body(REPO / "agents" / f"{a}.md")
            self.assertIn("[repo-read]", text, a)
            self.assertIn("rule 13", text, a)
            self.assertIn("Core capabilit", text, a)
            self.assertIn("private context", text, a)

    def test_hard_rules_survive(self):
        rules = (REPO / "agents" / "_shared_rules.md").read_text(encoding="utf-8")
        for phrase in ("Never fabricate", "✓ verified", "⚠ AI-reported", "append-only", "log in to anything",
                       "submit an application", "send a message", "spend money", "Stop at security checks",
                       "The activity log is public", "counts and generic descriptions only"):
            self.assertIn(phrase, rules)

    def test_no_private_locations_in_public_files(self):
        files = [*(REPO / "agents").rglob("*.md"), *(REPO / "prompts").rglob("*.md"), *(REPO / "docs").glob("*.md"),
                 *(REPO / "playbooks").glob("*.md"), REPO / "README.md", REPO / "CLAUDE.md", REPO / "schedule.json"]
        for f in files:
            m = NOTION_ID.search(f.read_text(encoding="utf-8"))
            self.assertIsNone(m, f"{f.relative_to(REPO)}: {m}")


class ChatGPTPromptTests(unittest.TestCase):
    def prompt(self, a: str) -> str:
        text = (REPO / "prompts" / "chatgpt" / f"{a}.md").read_text(encoding="utf-8")
        m = re.search(r"^````text\n(.*?)\n````\s*$", text, re.S | re.M)
        self.assertIsNotNone(m, f"{a}: one ````text block")
        return m.group(1)

    def test_all_are_self_contained(self):
        for a in AGENTS:
            p = self.prompt(a)
            self.assertEqual(p.count(SLOT), 1, f"{a}: exactly one private-context slot")
            self.assertNotIn("```", p, f"{a}: no inner code fence, so the block copies cleanly")
            self.assertIsNone(VENDOR_TOOLS.search(p), a)
            for phrase in ("Do exactly ONE shift", "Never fabricate", "append-only", "log in", "submit an application",
                           "send a message", "spend money", "Stop at security checks", "PUBLIC", "三行中文小结",
                           "jsonl", '"source":"pasted"', "待入库的值班记录", "UNKNOWN"):
                self.assertIn(phrase, p, f"{a}: {phrase}")
            # the task title is the one the agent file gives
            _, agent_file = body(REPO / "agents" / f"{a}.md")
            task = re.search(r'Your first log event is start, with the task "([^"]+)"', p).group(1)
            self.assertIn(f'task "{task}"', agent_file, a)
        self.assertTrue((REPO / "prompts" / "chatgpt" / "README.md").exists())

    def test_example_log_line_is_accepted_by_the_ingest_tool(self):
        root = Path(tempfile.mkdtemp(prefix="office-prompt-"))
        try:
            for d in ("tools", "schema", "office"):
                shutil.copytree(REPO / d, root / d)
            os.environ["OFFICE_ROOT"] = str(root)
            os.environ["OFFICE_LOG_NO_GIT"] = "1"
            sys.path.insert(0, str(root / "tools"))
            for m in ("office_log", "ingest_pasted_log"):
                sys.modules.pop(m, None)
            ing = importlib.import_module("ingest_pasted_log")
            now = dt.datetime(2026, 12, 15, 15, 0, tzinfo=dt.timezone.utc)
            for a in AGENTS:
                line = next(x.strip() for x in self.prompt(a).splitlines() if x.strip().startswith('{"ts":'))
                ev = json.loads(line)
                self.assertEqual(ev["agent"], a)
                events, errs, _ = ing.check_block(line, now=now)
                self.assertEqual(errs, [], a)
                events, errs, _ = ing.check_block(line.replace("2026-12-15T14:07:10Z", "UNKNOWN"), now=now)
                self.assertEqual(errs, [], a)
            rules = (REPO / "agents" / "_shared_rules.md").read_text(encoding="utf-8")
            block = re.search(r"```jsonl\n(.*?)```", rules, re.S).group(1).replace("<agent>", "scout")
            events, errs, _ = ing.check_block(block, now=now)
            self.assertEqual(errs, [], "the example in shared rule 8 must be a valid block")
            self.assertEqual(len(events), 4)
        finally:
            sys.path.remove(str(root / "tools"))
            os.environ.pop("OFFICE_LOG_NO_GIT", None)
            shutil.rmtree(root, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
