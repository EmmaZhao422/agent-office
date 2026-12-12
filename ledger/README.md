# Verification ledger

Append-only record of every claim Checker has re-checked against a primary source.

- One file per month: `verification/YYYY-MM.jsonl`, one JSON object per line.
- Only `checker` writes here. Lines are never edited or removed; a re-check is a new line.
- Marks: `✓` the source supports the claim, `✗` the source contradicts it, `?` could not be determined.
- Claims from Emma's private Notion drafts appear with `"claim": null`: the count is public, the content is not.

Line format: see `agents/checker.md`.
