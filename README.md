```
██╗    ██╗███████╗██╗    ██╗███████╗██████╗      ██████╗ ███████╗███████╗
██║    ██║██╔════╝██║    ██║██╔════╝██╔══██╗    ██╔═══██╗██╔════╝██╔════╝
██║ █╗ ██║█████╗  ██║ █╗ ██║█████╗  ██████╔╝    ██║   ██║███████╗███████╗
██║███╗██║██╔══╝  ██║███╗██║██╔══╝  ██╔══██╗    ██║   ██║╚════██║╚════██║
╚███╔███╔╝███████╗╚███╔███╔╝███████╗██║  ██║    ╚██████╔╝███████║███████║
 ╚══╝╚══╝ ╚══════╝ ╚══╝╚══╝ ╚══════╝╚═╝  ╚═╝     ╚═════╝ ╚══════╝╚══════╝

                The open engineering foundation by Wewer
```

> We believe good tooling should be shared, not rebuilt by every team. This repository is Wewer's collection of Claude Code skills and mods: the plugins our engineers use every day, released in the open. It contains no client logic or proprietary business code — only tooling we trust and keep refining in the open.

Built and maintained by [Wewer Technologies Inc.](https://wewer.io) — used daily by our own team, not abandoned.

---

## What this is

A [Claude Code](https://claude.com/claude-code) plugin marketplace. Each folder is one self-contained plugin with its own version, README and tests. Add the marketplace once, then install only the plugins you want.

Every plugin here does one job, explains what it reads and writes, and is versioned and tagged on its own.

## Plugins

| Plugin                               | Kind | What it does                                                                         | Version |
| ------------------------------------ | ---- | ------------------------------------------------------------------------------------ | ------- |
| [**progress-pane**](progress-pane/)  | Mod  | A btop-style side pane: plan progress, open questions, session usage and system load | `1.0.0` |

---

## Quick start

In any Claude Code terminal session:

```
/plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

Answer `y` to add the marketplace (first time only), then press Enter to install at user scope. The plugin is active immediately — no restart, no GitHub login.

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
├── CLAUDE.md                # Conventions for AI agents working in this repo
├── SECURITY.md              # How to report a vulnerability
├── LICENSE
└── NOTICE
```

---

## Versioning and releases

Every plugin follows [semantic versioning](https://semver.org) on its own. Its version lives in `<plugin>/.claude-plugin/plugin.json`.

| Change                          | Bump  | Example           |
| ------------------------------- | ----- | ----------------- |
| Bug fix                         | patch | `1.0.0` → `1.0.1` |
| New feature, nothing breaks     | minor | `1.0.0` → `1.1.0` |
| Change that breaks existing use | major | `1.0.0` → `2.0.0` |

Each release is an annotated tag named `<plugin>--v<version>`, for example [`progress-pane--v1.0.0`](https://github.com/wewer-inc/wewer-claude-skills/tree/progress-pane--v1.0.0). Release tags are protected: once published, they are never moved or deleted. `main` carries the latest work, and installs track it.

### Release checklist (maintainers)

```bash
claude plugin test <plugin>         # run the plugin's tests
claude plugin validate .            # validate the marketplace and every plugin
# bump "version" in <plugin>/.claude-plugin/plugin.json and the Plugins table above
git commit -am "<plugin>: <what changed> (vX.Y.Z)"
git push origin main
claude plugin tag <plugin> --push   # creates and pushes <plugin>--vX.Y.Z
```

---

## Questions and requests

This repository is read-only: issues are closed, outside pull requests are not merged, and no CI runs on it. That keeps what you install exactly what we ship.

For questions, bug reports, feature requests or ideas for new plugins, email us at **hello [at] wewer [dot] io**.

For security issues, see [SECURITY.md](SECURITY.md) — please don't report them in public.

---

## License

Copyright 2026 Wewer Technologies Inc. Licensed under the [Apache License 2.0](LICENSE).
