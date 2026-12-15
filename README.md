```
██╗    ██╗███████╗██╗    ██╗███████╗██████╗      ██████╗ ███████╗███████╗
██║    ██║██╔════╝██║    ██║██╔════╝██╔══██╗    ██╔═══██╗██╔════╝██╔════╝
██║ █╗ ██║█████╗  ██║ █╗ ██║█████╗  ██████╔╝    ██║   ██║███████╗███████╗
██║███╗██║██╔══╝  ██║███╗██║██╔══╝  ██╔══██╗    ██║   ██║╚════██║╚════██║
╚███╔███╔╝███████╗╚███╔███╔╝███████╗██║  ██║    ╚██████╔╝███████║███████║
 ╚══╝╚══╝ ╚══════╝ ╚══╝╚══╝ ╚══════╝╚═╝  ╚═╝     ╚═════╝ ╚══════╝╚══════╝

                The open engineering foundation by Wewer
```

> We believe good tooling should be shared, not rebuilt by every team. This repository is Wewer's collection of Claude Code skills and mods: the plugins our engineers use every day, released in the open. It contains no client logic or proprietary business code - only tooling we trust and keep refining in the open.

Built and maintained by [Wewer Technologies Inc.](https://wewer.io) - used daily by our own team, not abandoned.

---

## What this is

A [Claude Code](https://claude.com/claude-code) plugin marketplace. Each folder is one self-contained plugin with its own version, README and tests. Add the marketplace once, then install only the plugins you want.

Every plugin here does one job, explains what it reads and writes, and is versioned and tagged on its own.

## Plugins

| Plugin                               | Kind | What it does                                                                         | Version |
| ------------------------------------ | ---- | ------------------------------------------------------------------------------------ | ------- |
| [**progress-pane**](progress-pane/)  | Mod  | A btop-style side pane: plan progress, open questions, session usage and system load | `1.0.0` |

[![progress-pane beside a Claude Code session: the plan with its phases and tasks, recent activity, an open question, and session and system meters](assets/progress-pane/hero.png)](progress-pane/)

<sub>progress-pane beside a Claude Code session. All screenshots use made-up sample data.</sub>

---

## Quick start

In any Claude Code terminal session:

```
/plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

Answer `y` to add the marketplace (first time only), then press Enter to install at user scope. The plugin is active immediately - no restart, no GitHub login.

From a shell:

```bash
claude plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

In the desktop app: **+** next to the prompt box → **Plugins** → **Add marketplace** → `wewer-inc/wewer-claude-skills` → **Add plugin**.

### Updating

```bash
claude plugin marketplace update wewer-claude-skills   # fetch the latest catalogue
claude plugin update <plugin>                          # update one plugin
```

Each plugin is versioned on its own, and every release is tagged `<plugin>--v<version>`, for example [`progress-pane--v1.0.0`](https://github.com/wewer-inc/wewer-claude-skills/tree/progress-pane--v1.0.0). Installs follow `main`.

---

## Repository structure

```
.
├── .claude-plugin/
│   └── marketplace.json     # The catalogue: every plugin in this repo
├── progress-pane/           # One folder per plugin
│   ├── .claude-plugin/
│   │   └── plugin.json      # Name, version, description, license
│   ├── hooks/               # The plugin's code
│   ├── tests/               # Its tests
│   └── README.md            # Install, usage and configuration
├── assets/                  # Screenshots for the READMEs, kept out of plugin installs
├── CLAUDE.md                # Conventions and release steps for maintainers and AI agents
├── SECURITY.md              # How to report a vulnerability
├── LICENSE
└── NOTICE
```

---

## Questions and requests

This repository is read-only: issues are closed, outside pull requests are not merged, and no CI runs on it. That keeps what you install exactly what we ship.

For questions, bug reports, feature requests or ideas for new plugins, email us at **hello [at] wewer [dot] io**.

For security issues, see [SECURITY.md](SECURITY.md) - please don't report them in public.

---

## License

Copyright 2026 Wewer Technologies Inc. Licensed under the [Apache License 2.0](LICENSE).
