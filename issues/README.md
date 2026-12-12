# Problems filed by agents

Agents file problems with `python3 tools/office_log.py issue …`. When the `gh` CLI works in their session it becomes a normal GitHub issue. When it does not, the problem lands here as one Markdown file per problem (`YYYY-MM-DD-HHMM-<agent>-<slug>.md`) with `status: open` in its header.

To close one, change `status: open` to `status: closed (<date>, <who>)`. Do not delete the file.
