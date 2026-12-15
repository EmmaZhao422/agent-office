"""The site build: the generated Agents page must come from the real files and stay honest."""
import importlib
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
build_site = importlib.import_module("build_site")


class AgentsPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.office = build_site.build_office()
        cls.html = build_site.build_agents_page(cls.office)
        cls.schedule = json.loads((ROOT / "schedule.json").read_text(encoding="utf-8"))

    def test_every_agent_has_a_profile(self):
        for a in self.office["agents"] + self.office["on_call"]:
            self.assertIn(f'id="{a["id"]}"', self.html)
            self.assertIn(a["name"], self.html)

    def test_hard_rules_come_from_the_agent_files(self):
        for a in self.office["agents"]:
            text = (ROOT / a["file"]).read_text(encoding="utf-8")
            first = build_site._bullets(build_site._section(text, "Hard rules"))[0]
            self.assertIn(build_site._inline(first), self.html, a["id"])

    def test_schedule_state_is_stated(self):
        shifts = self.schedule["shifts"]
        if not any(s.get("enabled", True) for s in shifts):
            self.assertIn("None of the scheduled tasks is enabled", self.html)
            self.assertEqual(self.html.count("<strong>Not enabled:</strong>"), len(shifts))
        else:
            self.assertNotIn("None of the scheduled tasks is enabled", self.html)

    def test_only_public_links(self):
        for url in re.findall(r'href="(https?://[^"]+)"', self.html):
            self.assertTrue(build_site.PUBLIC_LINK.match(url), url)
        self.assertNotIn("notion.so", self.html)

    def test_public_link_filter(self):
        ok = build_site.PUBLIC_LINK.match
        self.assertTrue(ok("https://github.com/EmmaZhao422/agent-office/blob/main/reports/daily/2026-12-12.md"))
        self.assertTrue(ok("https://emmazhao422.github.io/agent-office/"))
        self.assertFalse(ok("https://www.notion.so/some-private-page"))
        self.assertFalse(ok("https://github.com/someone-else/repo"))
        self.assertFalse(ok("http://github.com/EmmaZhao422/agent-office"))
        self.assertFalse(ok('https://github.com/EmmaZhao422/x" onclick="'))

    def test_log_text_is_escaped(self):
        self.assertNotIn("<script", self.html.lower())
        self.assertEqual(build_site._inline("<b>x</b> `a<b` **y**"), "&lt;b&gt;x&lt;/b&gt; <code>a&lt;b</code> <strong>y</strong>")

    def test_cron_words(self):
        self.assertEqual(build_site._cron_words("15 4 * * *"), "once a day, at 04:15 UTC")
        self.assertEqual(build_site._cron_words("40 0,12 * * *"), "twice a day, at 00:40, 12:40 UTC")
        self.assertEqual(build_site._cron_words("31 2,8,14,20 * * *"), "4 times a day, at 02:31, 08:31, 14:31, 20:31 UTC")
        self.assertEqual(build_site._cron_words("*/5 * * * 1"), "cron */5 * * * 1 (UTC)")

    def test_relative_paths_only(self):
        for ref in re.findall(r'(?:href|src)="([^"#]+)"', self.html):
            self.assertFalse(ref.startswith("/"), ref)


class SiteSources(unittest.TestCase):
    def test_site_uses_relative_paths_and_no_cdn(self):
        index = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
        for ref in re.findall(r'(?:href|src)="([^"#]+)"', index):
            self.assertTrue(ref.startswith("./"), ref)

    def test_decoration_is_declared(self):
        """Whatever is drawn without a log line behind it must be named as decoration where visitors read it."""
        index = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        for word in ("cat", "clock", "monitor"):
            self.assertIn(word, index, word)
            self.assertIn(word, readme, word)


if __name__ == "__main__":
    unittest.main()
