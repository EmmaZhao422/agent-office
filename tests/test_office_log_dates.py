"""Regression: ISO dates and timestamps must not be redacted as phone numbers (found by chief, 2026-12-12)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import office_log  # noqa: E402


def test_dates_survive():
    text, notes = office_log._clean("shift at 2026-12-12 21:05 ET, note 2026-12-12: 12 rows", 200)
    assert "2026-12-12 21:05 ET" in text and "[redacted]" not in text
    assert not any("phone" in n for n in notes)


def test_phone_still_redacted():
    text, notes = office_log._clean("call +1 919 555 0100 now", 200)
    assert "[redacted]" in text and "555" not in text
