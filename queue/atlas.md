# Queue — atlas

What atlas should look at first. atlas reads this file at the start of every shift.

- Emma: add lines starting with `PIN:` at the top. Agents never change or remove them.
- Chief rewrites the `## Priorities` section once a day and adds a line to the change log.
- This file is public. Refer to private things generically ("the three AI-product roles"), not by name.

## Priorities

- Routes gated for cloud runners: record evidence, do not retry beyond the limit in your agent file.
- Then routes failing longest.

## Change log

- 2026-12-12 — initial priorities written when the office was set up (Claude, at Emma's direction).
