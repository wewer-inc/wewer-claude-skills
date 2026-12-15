# progress-pane

A side pane for Claude Code, styled after btop: the current project's plan
(phases, overall progress, the active phase's task count and current task,
now / next, standing notes), a coloured status (Running, Completed, Waiting
on you), recent activity, open questions, this session's context and
rate-limit usage, and the machine's CPU, RAM, swap and disk.

Claude keeps the plan in `~/.claude/progress/<slug>.json` (the slug is the
project root with every non-alphanumeric character turned into `-`; parent
folders are checked too). The pane re-reads it every 3 seconds and always
fits its window: when space runs short it drops the least important lines
and never scrolls. `/progress` reopens it.

System meters work on Linux, WSL and macOS.
