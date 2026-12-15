# progress-pane

A side pane for Claude Code, styled after btop. It shows:

- **plan**: the current project's plan, with its phases, overall progress, the active phase's task count and current task, `now` / `next`, and standing notes
- **status**: Running, Completed, Idle, or Waiting on you
- **activity**: the latest log entries
- **open questions**: what Claude is waiting on you for
- **session**: context use, rate limits and cost
- **system**: CPU, RAM, swap and disk (Linux, WSL and macOS)

The pane always fits its window. When space runs short it drops the least important lines instead of scrolling.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

Answer `y` to add the marketplace, then press Enter to install at user scope so the pane loads in every project. It becomes active right away. If you close it, type `/progress` to reopen it.

From a shell instead:

```sh
claude plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

In the desktop app, where `/plugin` doesn't run, click **+** next to the prompt box, then **Plugins** → **Add marketplace** → `wewer-inc/wewer-claude-skills` → **Add plugin**.

**The repo is private.** Installing only works if you have read access to `wewer-inc/wewer-claude-skills` and git on your machine can already reach github.com: either an SSH key, or `gh auth login` followed by `gh auth setup-git`. The install never prompts for a login.

To update: `claude plugin marketplace update wewer-claude-skills`, then `claude plugin update progress-pane`.

### Running it from a clone (for development)

To work on the pane itself, load it from your clone instead of the installed copy:

1. `gh repo clone wewer-inc/wewer-claude-skills`
2. In `~/.claude/settings.json`, point Claude Code at the folder:

   ```json
   {
     "env": {
       "CLAUDE_CODE_PLUGIN_DIRS": "/absolute/path/to/wewer-claude-skills/progress-pane"
     }
   }
   ```

   For a single session only, use `claude --plugin-dir /absolute/path/to/wewer-claude-skills/progress-pane`.
3. Start a new session. Edits load in the next session.

Don't run the installed copy and the clone at the same time: you'd get two panes. Run `claude plugin disable progress-pane` while developing.

## Feeding it a plan

The pane only reads; Claude writes the plan. It looks for

```
~/.claude/progress/<slug>.json
```

where `<slug>` is the session's project root with every character that isn't a letter or digit replaced by `-`. For example, `/mnt/d/work/my-app` becomes `-mnt-d-work-my-app`. If that file doesn't exist, the pane checks each parent folder in turn, so one file covers a project's subfolders and worktrees. The pane re-reads the file every 3 seconds. If `CLAUDE_CONFIG_DIR` is set, it is used in place of `~/.claude`.

Claude only keeps this file current if you tell it to. Add the block below to `~/.claude/CLAUDE.md`, which applies to every project, or to one project's `CLAUDE.md`.

### Instructions for Claude (copy into CLAUDE.md)

````markdown
## Progress pane

I use the `progress-pane` side pane. It reads plan progress from
`~/.claude/progress/<slug>.json`, where the slug is the session's project root
with every non-alphanumeric character replaced by `-`
(`/mnt/d/work/my-app` → `-mnt-d-work-my-app`). Parent folders are checked too.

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

### Field reference

| Field | Type | Shown as |
| --- | --- | --- |
| `title` | string, required | Plan heading |
| `status` | `running` \| `completed` \| `idle` | Status badge. Defaults to Running when a plan exists. Any `waiting` entry overrides it with "Waiting on you". |
| `phases[]` | `{ name, weight?, done, total, note? }` | One bar per phase. Overall % is the weighted average of `done / total`; `weight` defaults to 1. A phase with `0 < done < total` is the active one. |
| `tasks` | `{ heading, items[] }` | Under the active phase: "n/m tasks" plus the item whose `status` is `active`. Items are not listed one by one. |
| `started` | string | "since …" next to the phase count |
| `now`, `next` | string | One line each |
| `notes[]` | string | Lines starting with `!` |
| `log[]` | `{ at?, text }` | Activity box. Shows the newest 8, newest first. |
| `waiting[]` | string | Open questions box. It is always shown and says "Nothing waiting on you" when empty. |

The types are in [`types/index.d.ts`](types/index.d.ts).

## Developing

| File | Purpose |
| --- | --- |
| `.claude-plugin/plugin.json` | Name, **version**, description, author |
| `hooks/hooks.json` | Loads `register.tsx` |
| `hooks/register.tsx` | Everything: sampling the plan, system and session data, and drawing the pane |
| `types/index.d.ts` | Plan file and snapshot types |
| `tests/pane.test.tsx` | Layout tests at several pane sizes, plus macOS meter parsing |

Run the tests and checks from the repo root:

```sh
claude plugin test progress-pane
claude plugin validate progress-pane
```

Changes to `register.tsx` load in the next session.
