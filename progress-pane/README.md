# progress-pane

> A btop-style side pane for Claude Code. See where a long piece of work stands, what Claude is waiting on you for, and how much of your context and machine it is using, without asking.

Part of [**wewer-claude-skills**](../) · Apache 2.0 · v1.0.0

![progress-pane beside a Claude Code session: the plan with its phases and tasks, recent activity, an open question, and session and system meters](../assets/progress-pane/hero.png)

<sub>All screenshots use made-up sample data.</sub>

---

## What it shows

<table>
  <tr>
    <td width="50%"><img src="../assets/progress-pane/pane-running.png" alt="The pane mid-work: one phase active, a question waiting"></td>
    <td width="50%"><img src="../assets/progress-pane/pane-completed.png" alt="The pane when the work is done: every phase complete, nothing waiting"></td>
  </tr>
  <tr>
    <td align="center"><b>Mid-work</b><br>One phase active, a question waiting on you</td>
    <td align="center"><b>Done</b><br>Every phase complete, nothing waiting</td>
  </tr>
</table>

### Plan

<img src="../assets/progress-pane/detail-plan.png" alt="The plan box" width="640">

The work's title and overall progress, then one bar per phase. Under the active phase: its task count, the task in progress, and the phase's note. Then `now`, `next`, and standing notes marked `!`. The top border carries the status (Running, Completed, Idle, or **Waiting on you**) and the bottom border says how long ago the plan was last updated.

### Activity

<img src="../assets/progress-pane/detail-activity.png" alt="The activity box" width="640">

The latest milestones, newest first.

### Open questions

<img src="../assets/progress-pane/detail-questions.png" alt="The open questions box, with one question and with none" width="640">

Everything Claude is waiting on you for. It is always on screen, even when empty, and any open question turns the status to **Waiting on you**.

### Session and system

<img src="../assets/progress-pane/detail-meters.png" alt="The session and system meters" width="640">

Context window use, the 5-hour and 7-day rate limits, and the session's cost. Then CPU, RAM, swap and disk, on Linux, WSL and macOS.

### Fits any window

<img src="../assets/progress-pane/pane-narrow.png" alt="The pane in a narrow window, with a single load line" width="360">

The pane never scrolls. When space runs short it drops the least important lines first, and folds the session and system boxes into a single CPU / RAM / context line.

---

## Install

In any Claude Code terminal session:

```
/plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

Answer `y` to add the marketplace, then press Enter to install at user scope so the pane loads in every project. It opens right away; if you close it, type `/progress` to bring it back.

From a shell:

```bash
claude plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

In the desktop app: **+** next to the prompt box → **Plugins** → **Add marketplace** → `wewer-inc/wewer-claude-skills` → **Add plugin**.

To update:

```bash
claude plugin marketplace update wewer-claude-skills
claude plugin update progress-pane
```

---

## Give it a plan

The pane only reads. Claude writes the plan to a JSON file, and the pane re-reads it every 3 seconds:

```
~/.claude/progress/<slug>.json
```

`<slug>` is the session's project folder with every character that isn't a letter or digit replaced by `-`, so `/home/me/my-app` becomes `-home-me-my-app`. If that file doesn't exist, the pane tries each parent folder in turn, so one file covers a project's subfolders and worktrees. When `CLAUDE_CONFIG_DIR` is set, it replaces `~/.claude`.

**Claude only keeps this file current if you ask it to.** Paste the block below into `~/.claude/CLAUDE.md` to turn it on for every project, or into one project's `CLAUDE.md`.

### Instructions for Claude

````markdown
## Progress pane

I use the `progress-pane` side pane. It reads plan progress from
`~/.claude/progress/<slug>.json`, where the slug is the session's project root
with every non-alphanumeric character replaced by `-`
(`/home/me/my-app` → `-home-me-my-app`). Parent folders are checked too.

Keep the file current whenever a conversation runs multi-step work (a plan,
phases, tasks, a long build):
- Create it when the work starts. Update it at every milestone: a task starts or
  finishes, a commit lands, a review comes back, a push or deploy, a new or
  answered question. Don't wait to be asked.
- Write it with a script. Never type timestamps into it; the pane takes
  "updated" from the file's modified time.
- Shape:
  ```json
  {
    "title": "Short name of the work",
    "status": "running | completed | idle",
    "phases": [ { "name": "Phase 1 · …", "weight": 20, "done": 1, "total": 1, "note": "optional" } ],
    "tasks": { "heading": "Phase 2 tasks", "items": [ { "id": "1", "name": "…", "status": "done | active | todo" } ] },
    "started": "Dec 6",
    "now": "One line: what is happening right now",
    "next": "One line: what comes after it",
    "notes": [ "Standing caveats: carried items, deploy notes, blockers" ],
    "log": [ { "at": "14:52", "text": "Milestone, newest last; at comes from `date +%H:%M`" } ],
    "waiting": [ "Each open question for me, one per entry" ]
  }
  ```
- `waiting` holds open questions. Any entry there shows "Waiting on you", so
  clear each one as soon as it is answered.
- Set `status` to `completed` when the work is done, `idle` when nothing is in
  progress.
- Append a `log` entry at every milestone; keep about the last 20.
- Keep `now`, `next` and questions short: each is one line, cut at the pane's width.
````

### Plan file reference

| Field       | Type                                    | Shown as |
| ----------- | --------------------------------------- | -------- |
| `title`     | string, required                        | The plan's heading |
| `status`    | `running` \| `completed` \| `idle`      | The status badge. Defaults to Running when a plan exists; any `waiting` entry overrides it with **Waiting on you** |
| `phases[]`  | `{ name, weight?, done, total, note? }` | One bar per phase. Overall progress is the average of `done / total` weighted by `weight` (default 1). The phase with `0 < done < total` is the active one |
| `tasks`     | `{ heading, items[] }`                  | Under the active phase: "n/m tasks" and the item whose `status` is `active` |
| `started`   | string                                  | "since …" beside the phase count |
| `now`       | string                                  | One line: what's happening |
| `next`      | string                                  | One line: what comes after |
| `notes[]`   | string                                  | Lines marked `!` |
| `log[]`     | `{ at?, text }`                         | The activity box, newest 8, newest first |
| `waiting[]` | string                                  | The open questions box |

The full types are in [`types/index.d.ts`](types/index.d.ts).

---

## Privacy

Everything stays on your machine. The pane reads its plan file, `/proc` (or `sysctl`, `vm_stat` and `ps` on macOS) and `df`, plus the session's usage figures from Claude Code. It writes no files and makes no network requests.

---

## Development

| File                          | Purpose |
| ----------------------------- | ------- |
| `.claude-plugin/plugin.json`  | Name, version, description, license |
| `hooks/hooks.json`            | Loads `register.tsx` |
| `hooks/register.tsx`          | The whole plugin: reads the plan, samples system and session data, draws the pane |
| `types/index.d.ts`            | Plan file and snapshot types |
| `tests/pane.test.tsx`         | Layout tests at several pane sizes, and macOS meter parsing |

To run it from a clone instead of the installed copy:

```bash
gh repo clone wewer-inc/wewer-claude-skills
claude plugin disable progress-pane    # avoid running two panes at once
claude --plugin-dir "$PWD/wewer-claude-skills/progress-pane"
```

To load your clone in every session, set `CLAUDE_CODE_PLUGIN_DIRS` to the same folder in the `env` block of `~/.claude/settings.json`. Code changes load when the next session starts.

Run the checks from the repo root:

```bash
claude plugin test progress-pane
claude plugin validate .
```

---

## Questions and requests

Email **hello [at] wewer [dot] io**. For security issues, see [SECURITY.md](../SECURITY.md).
