# Changelog

Every release of progress-pane, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html): a version ending in `-beta.N` is a pre-release.

## [2.0.0-beta.1] - 2026-12-16

A beta: see the note at the top of the [README](README.md).

### Added

- **The Claude desktop app.** In the Code tab the pane is drawn in the app's own style, follows light and dark mode, and shows the plan's progress, or the key meters, when minimized.
- **The app's checklist and questions.** In the desktop app the pane shows a copy of the checklist Claude keeps for the current request, and the questions in any question card Claude opens.
- **The `progress` tool.** Claude keeps the plan through a tool the pane provides, with no instructions to paste into `CLAUDE.md`.
- **A path line:** the session's folder and git branch, at the top.
- **A changes box, off by default:** files not committed, lines added and removed, and commits not pushed.
- **The session's estimated cost**, in the session box.
- **Settings** for the changes box, the system box, and when the pane opens (`always`, `plan` or `manual`). Change them in `/config` or ask Claude.
- **Windows meters:** CPU, RAM, swap and disk.

### Changed

- **One plan per session, breaking:** plans live in `~/.claude/progress/sessions/` instead of one file per project. See [Upgrading from 1.x](README.md#upgrading-from-1x).
- A session's plan follows it through `/clear`, plan mode's "clear context and implement", `/branch`, `/resume` and `/rewind`.
- The plan, activity and open questions boxes show only when the session has a plan.
- Plans untouched for 30 days are deleted when a session starts.
- A long title is shortened before the overall percentage, never the percentage.

### Fixed

- A plan from an earlier or a different session no longer shows in a new one.
- Line breaks and stray control characters in a hand-edited plan no longer break the pane.

## [1.0.0] - 2026-12-15

First release: a side pane in the terminal with the project's plan, read from `~/.claude/progress/<slug>.json`, its open questions, the session's context and rate-limit use, and the machine's CPU, RAM, swap and disk.

[2.0.0-beta.1]: https://github.com/wewer-inc/wewer-claude-skills/compare/progress-pane--v1.0.0...progress-pane--v2.0.0-beta.1
[1.0.0]: https://github.com/wewer-inc/wewer-claude-skills/tree/progress-pane--v1.0.0
