# progress-pane

> A btop-style side pane for Claude Code, in the terminal and the desktop app. See where a long piece of work stands, what Claude is waiting on you for, and how much of your context and machine it is using, without asking.

Part of [**wewer-claude-skills**](../) · Apache 2.0 · v2.0.0-beta.1 · [Changelog](CHANGELOG.md)

![progress-pane beside a Claude Code session: the plan with its phases and tasks, recent activity, an open question, and session and system meters](../assets/progress-pane/hero.png)

<sub>All screenshots use made-up sample data.</sub>

> [!NOTE]
> **Version 2.0 is in beta.** progress-pane is part of our daily work, but 2.0 is new and has been tried on only a few setups so far: the desktop app on Windows, and the terminal on Linux under WSL. It hasn't been tested on macOS yet. Its desktop features also rely on parts of the app that aren't a published interface, so an app update could change how they behave.
>
> Please treat it as early software, provided as is and without warranty under the [Apache 2.0 license](../LICENSE). If something looks wrong, or you have an idea, we'd love to hear from you at hello [at] wewer [dot] io.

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

Each session has its own pane and its own plan. The top line shows the session's folder and git branch.

### Plan

<img src="../assets/progress-pane/detail-plan.png" alt="The plan box" width="640">

The work's title and overall progress, then one bar per phase. Under the active phase: its task count, the task in progress, and the phase's note. Then `now`, `next`, and standing notes marked `!`. The top border carries the status (Running, Completed, Idle, or **Waiting on you**) and the bottom border says how long ago the plan was last updated. A session with no plan shows no plan box.

### Activity

<img src="../assets/progress-pane/detail-activity.png" alt="The activity box" width="640">

The latest milestones, newest first.

### Open questions

<img src="../assets/progress-pane/detail-questions.png" alt="The open questions box, with one question and with none" width="640">

Everything Claude is waiting on you for. While there is a plan it is always on screen, even when empty, and any open question turns the status to **Waiting on you**.

In the desktop app it also lists the questions Claude is asking you right now in the app's question card, plan or no plan, until you answer or skip them.

### Changes (optional)

<img src="../assets/progress-pane/detail-changes.png" alt="The changes box: files changed, lines added and removed, commits not pushed" width="640">

Files not committed, lines added and removed, and commits not pushed, for the session's git repository. It is off by default: see [Settings](#settings).

### Session and system

<img src="../assets/progress-pane/detail-meters.png" alt="The session and system meters" width="640">

Context window use, the 5-hour and 7-day rate limits, and the session's cost. The cost is Claude Code's own estimate, shown as `~$`, not your bill. Then CPU, RAM, swap and disk, on Windows, macOS, Linux and WSL.

### Fits any window

<img src="../assets/progress-pane/pane-narrow.png" alt="The pane in a narrow window, with a single load line" width="360">

In the terminal the pane never scrolls. When space runs short it drops the least important lines first, and folds the session and system boxes into a single CPU / RAM / context line.

### In the desktop app

In the Code tab of the Claude desktop app, the pane is drawn in the app's own style: its font, sizes and background, with text in your theme's colors, so it follows light and dark mode. The section labels and the red-to-yellow bars keep the pane's colors. The plan shows its title and how far along it is over a slim progress bar.

The app keeps a checklist of the current request's steps under Claude's latest message. The pane shows a copy of it under the plan, so one glance covers both: the plan for the whole session, and the steps of the request in hand. When you send another message the copy stays, marked **From before your last message** as the app marks its own, until Claude changes the list.

Minimized, the pane shows the plan and its progress, or the CPU, RAM and context meters when there is no plan.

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

In the desktop app's Code tab: **+** next to the prompt box → **Plugins** → **Add marketplace** → `wewer-inc/wewer-claude-skills` → **Add plugin**. There the pane is drawn in the app's own style; see [In the desktop app](#in-the-desktop-app).

It runs on Windows, macOS, Linux and WSL, with nothing else to install.

To update:

```bash
claude plugin marketplace update wewer-claude-skills
claude plugin update progress-pane
```

---

## Give it a plan

There is nothing to set up. The pane gives Claude a `progress` tool, and its description tells Claude when to use it: as soon as multi-step work starts, and at every milestone after that. Claude sends only what changed, for example:

```json
{ "task": [{ "id": "4", "status": "done" }], "log": "Task 4 committed", "now": "Starting task 5" }
```

The pane merges the change into the plan, adds the times itself, saves it and redraws at once. The tool never asks for permission, and only the main conversation can use it, not subagents.

To start a plan yourself, ask: *"Track this work in the progress pane."* To see what Claude has stored, ask it to read the plan back.

In the desktop app, Claude also keeps the app's checklist, as the app asks. There the pane tells Claude what each one is for: the checklist holds the steps of the current request, and the `progress` tool holds work that spans several requests, with its phases, what comes next and the questions waiting on you. A request finished in one turn gets the checklist only, and no plan.

The checklist tool belongs to the app, not to a published interface. If an app update renames or reshapes it, the pane's checklist stays empty and everything else keeps working.

### Where the plan lives

Each session's plan is a file of its own:

```
~/.claude/progress/sessions/<session id>.json
```

`~` is your `HOME` folder, or on Windows `%USERPROFILE%` when `HOME` isn't set, so usually `%USERPROFILE%\.claude\progress\sessions\`. When `CLAUDE_CONFIG_DIR` is set, it replaces `~/.claude`. Plans untouched for 30 days are deleted when a session starts, except the plan of the session being started.

When the conversation changes inside a session:

| You run | The plan |
| --- | --- |
| `/clear` | The pane starts empty |
| Plan mode's "clear context and implement" | Carried over |
| `/branch` | Copied; the two plans then go their own ways |
| `/resume` | The resumed session's own plan |
| `/rewind` | Kept |
| `/compact` | Kept |

### Plan file reference

You don't need to write this file: the tool does. It is plain JSON, so you can read it, and if you edit it by hand and break its shape, the pane stops drawing the plan and Claude is asked to send it again in full.

| Field       | Type                                    | Shown as |
| ----------- | --------------------------------------- | -------- |
| `title`     | string, required                        | The plan's heading |
| `status`    | `running` \| `completed` \| `idle`      | The status badge. Defaults to Running when a plan exists; any `waiting` entry overrides it with **Waiting on you** |
| `phases[]`  | `{ name, weight?, done, total, note? }` | One bar per phase. Overall progress is the average of `done / total` weighted by `weight` (default 1). A phase with `0 < done < total` is active |
| `tasks`     | `{ heading, items[] }`                  | Under the first active phase: "n/m tasks" and the item whose `status` is `active`. A plan with tasks and no phases takes its percentage from the tasks |
| `started`   | string                                  | "since …" beside the phase count |
| `now`       | string                                  | One line: what's happening |
| `next`      | string                                  | One line: what comes after |
| `notes[]`   | string                                  | Lines marked `!` |
| `log[]`     | `{ at?, text }`                         | The activity box, newest 8, newest first |
| `waiting[]` | string                                  | The open questions box |

The full types are in [`types/index.d.ts`](types/index.d.ts).

---

## Settings

Change them in `/config`, or ask Claude, for example *"turn on the changes box in my pane"*. Both write the same setting, and the pane reloads with it.

| Setting   | Default  | What it does |
| --------- | -------- | ------------ |
| `changes` | off      | Show the changes box |
| `system`  | on       | Show CPU, RAM, swap and disk |
| `open`    | `always` | When the pane opens: `always` (every session), `plan` (once the session has a plan) or `manual` (only on `/progress`) |

`/progress` opens the pane whatever `open` says.

---

## Upgrading from 1.x

Version 1.x read one plan per project from `~/.claude/progress/<slug>.json`, and asked you to paste a block into `CLAUDE.md` telling Claude to write it. Version 2.0 keeps one plan per session and writes it through the `progress` tool, so:

1. **Delete the "Progress pane" block you pasted into `CLAUDE.md`.** Your own instructions outrank the tool's description, so a block left in place keeps Claude writing 1.x files that 2.0 never reads.
2. Optionally, delete the old `~/.claude/progress/*.json` files. The new plans are in `~/.claude/progress/sessions/`.

---

## Privacy

Everything stays on your machine, and the pane makes no network requests. It writes only its own plan files in `~/.claude/progress/sessions/`. It reads:

- the session's usage figures, and its folder and git branch for the top line, from Claude Code;
- system load from `/proc` and `df` on Linux and WSL, `sysctl`, `vm_stat`, `ps` and `df` on macOS, and Windows' own CIM classes through PowerShell on Windows;
- with the changes box on, the git status of the session's repository, which Claude Code answers only for a workspace you have trusted. The pane never runs git itself;
- in the desktop app, the checklist Claude sends to the app's own task list, which it copies and passes on unchanged, and the questions in any question card Claude opens, kept only while the card is open.

---

## Development

| File                          | Purpose |
| ----------------------------- | ------- |
| `.claude-plugin/plugin.json`  | Name, version, description, license, settings |
| `hooks/hooks.json`            | Loads `register.tsx` |
| `hooks/register.tsx`          | Wiring: session start and swaps, sampling, the tools, the pane |
| `hooks/store.ts`              | Plan files: reading, updating, swaps and cleanup |
| `hooks/tools.ts`              | The `progress` tool, and what Claude is told in the desktop app |
| `hooks/draw.tsx`              | Drawing the terminal pane, and fitting it to the window |
| `hooks/native.tsx`            | Drawing the pane in the desktop app's own style |
| `hooks/checklist.ts`          | Copying the desktop app's checklist, and the questions in its question card |
| `hooks/system.ts`             | CPU, RAM, swap and disk on each platform |
| `hooks/changes.ts`            | The changes box |
| `hooks/pathline.ts`           | The folder and branch line |
| `hooks/settings.ts`           | The settings and the `pane_settings` tool |
| `types/index.d.ts`            | Plan file, update and snapshot types |
| `tests/`                      | Tests for each of the above, at many pane sizes, in the terminal and the desktop app |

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
npx -p typescript tsc -p progress-pane   # type-check
```

The type-check reads the types Claude Code writes into `progress-pane/.claude-plugin/types/` once it has loaded the plugin, so load it once first.

---

## Questions and requests

Email **hello [at] wewer [dot] io**. For security issues, see [SECURITY.md](../SECURITY.md).
