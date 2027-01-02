# activity/inbox: drop box for pasted shift logs

For shifts run by an assistant that cannot push to this repository (for example ChatGPT). Such a shift ends by printing its log as a block of JSONL lines. To get that block into the office log from a browser:

1. Read the block. **This repository is public.** It must hold counts and generic descriptions only: no company or role names, no people, no Notion text, no private links.
2. On GitHub open this folder, choose **Add file → Create new file**.
3. Name it `<agent>-<date>-<time>.jsonl`, for example `scout-2026-12-15-0910.jsonl` (letters, digits, dot, dash, underscore; ending `.jsonl`, `.txt` or `.md`).
4. Paste the block (with or without its ``` fence lines) and **Commit changes** directly to `main`.
5. The workflow "Ingest pasted shift logs" runs within a minute or two. Accepted lines are appended to `activity/agents/<agent>/` with `"source": "pasted"` and the file disappears from this folder. A refused file is moved to `rejected/` next to a `.reason.txt` that says which line broke which rule, and GitHub reports the run as failed. Fix the block and add it again as a new file.

Only a push made by the repository owner is ingested. Nothing here is ever picked up from anyone else.

From a clone with push access the same thing is one command, without this folder:

```bash
python3 tools/ingest_pasted_log.py --dry-run shift.jsonl   # check only
python3 tools/ingest_pasted_log.py shift.jsonl             # append, commit, push
```

The rules a block must meet are in `docs/protocol.md`, section 5a, and at the top of `tools/ingest_pasted_log.py`.
