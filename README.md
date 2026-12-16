<pre align="center" aria-label="Wewer OSS">██╗    ██╗███████╗██╗    ██╗███████╗██████╗      ██████╗ ███████╗███████╗
██║    ██║██╔════╝██║    ██║██╔════╝██╔══██╗    ██╔═══██╗██╔════╝██╔════╝
██║ █╗ ██║█████╗  ██║ █╗ ██║█████╗  ██████╔╝    ██║   ██║███████╗███████╗
██║███╗██║██╔══╝  ██║███╗██║██╔══╝  ██╔══██╗    ██║   ██║╚════██║╚════██║
╚███╔███╔╝███████╗╚███╔███╔╝███████╗██║  ██║    ╚██████╔╝███████║███████║
 ╚══╝╚══╝ ╚══════╝ ╚══╝╚══╝ ╚══════╝╚═╝  ╚═╝     ╚═════╝ ╚══════╝╚══════╝
The open engineering foundation by Wewer Inc.
</pre>

<p align="center">
  <strong>Open-source plugins for <a href="https://claude.com/claude-code">Claude Code</a>, built and used daily at <a href="https://wewer.io">Wewer</a>.</strong>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="progress-pane/">Plugin guide</a> ·
  <a href="progress-pane/CHANGELOG.md">Changelog</a> ·
  <a href="#feedback">Feedback</a> ·
  <a href="LICENSE">Apache 2.0</a>
</p>

# progress-pane

**Pick up where you left off without scrolling through the chat.**

This Claude Code mod keeps the plan beside your conversation in the terminal or desktop app. See what’s done, what’s next, and where Claude needs your input.

[![Claude Code beside progress-pane. Three of six phases are complete, ranking is in progress, and one question is waiting for an answer.](assets/progress-pane/hero.png)](progress-pane/)

<sub>In this sample session, Claude is tuning search results. One decision is still open. Should freshness depend on the publish date or the last edit?</sub>

## Install

In a **Claude Code terminal session**, add the marketplace and install `progress-pane` with one command.

```text
/plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

If prompted, confirm the marketplace and choose **User** to use the pane across projects.

<details>
<summary><strong>Install from your shell</strong></summary>

```bash
claude plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills
```

If you already have a Claude Code session open, run `/reload-plugins` in that session.

</details>

<details>
<summary><strong>Install in the Claude desktop app</strong></summary>

1. In the **Code** tab, open a local session and click **+** beside the prompt.
2. Open **Add plugins** or **Plugins → Browse plugins**, depending on your version.
3. Choose **Add marketplace** and enter `wewer-inc/wewer-claude-skills`.
4. Select **progress-pane** and choose **Add plugin**.

</details>

> [!NOTE]
> **Version `2.0.0-beta.1`** targets Windows, macOS, and Linux. We’ve tested the Windows desktop app and the Linux terminal under WSL. macOS is still untested. Some desktop features rely on undocumented interfaces and may change with an app update.

### Try it

In a project with tests, try this prompt.

> Track this work in the progress pane. Find the test suite, run it, and summarize any failures. Ask me before changing files.

Claude updates the plan as it works. If you close the pane, type `/progress` to reopen it.

[Configure the pane](progress-pane/#settings) · [Upgrade from 1.x](progress-pane/#upgrading-from-1x) · [Read the full guide](progress-pane/)

## Inside the pane

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Where are we?</strong>
      <p>Follow each phase, see the active task, and check what comes next.</p>
      <img src="assets/progress-pane/detail-plan.png" alt="Plan with a progress bar for each phase and separate now and next lines">
    </td>
    <td width="50%" valign="top">
      <strong>Does Claude need me?</strong>
      <p>Open questions stay in one place. The status changes to <strong>Waiting on you</strong> when a decision is pending.</p>
      <img src="assets/progress-pane/detail-questions.png" alt="Open questions before and after a decision">
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>How much am I using?</strong>
      <p>Check context usage, rate limits, and Claude Code’s cost estimate alongside CPU, memory, swap, and disk usage.</p>
      <img src="assets/progress-pane/detail-meters.png" alt="Session usage and system resource meters">
    </td>
    <td width="50%" valign="top">
      <strong>Working in a split terminal?</strong>
      <p>The pane hides lower-priority details and folds the meters into one line as space gets tight.</p>
      <p align="center"><img src="assets/progress-pane/pane-narrow.png" width="65%" alt="Narrow terminal pane with a single line for CPU, memory, and context"></p>
    </td>
  </tr>
</table>

<sub>All screenshots use sample data.</sub>

### What the plugin reads and writes

The pane reads session usage and system load. Each session gets its own local plan file under `~/.claude/progress/sessions/` by default. The plugin itself makes no network requests.

[See all data the pane accesses](progress-pane/#privacy) · [Inspect the source](progress-pane/hooks/) · [Browse the tests](progress-pane/tests/)

## About the marketplace

We share the tools we use at Wewer so other teams can build on them. Use a plugin as it is, adapt it to your workflow, or borrow an idea for your own.

Each plugin in the [catalogue](.claude-plugin/marketplace.json) has its own guide, tests, and version. Install and update only the ones you use.

### Updates

To refresh the catalogue and update `progress-pane`, run both commands in your shell.

```bash
claude plugin marketplace update wewer-claude-skills
claude plugin update progress-pane@wewer-claude-skills
```

Run `/reload-plugins` in any open terminal session to load the update. Marketplace installs follow `main`. You can browse [release tags](https://github.com/wewer-inc/wewer-claude-skills/tags) by plugin using the format `<plugin>--v<version>`.

<details>
<summary><strong>Repository layout</strong></summary>

```text
.
├── .claude-plugin/marketplace.json   # Plugin catalogue
├── progress-pane/
│   ├── .claude-plugin/plugin.json    # Manifest and settings
│   ├── hooks/                        # Plugin implementation
│   ├── tests/                        # Plugin tests
│   ├── CHANGELOG.md                  # Release history
│   └── README.md                     # Usage, settings, and development
├── assets/                           # Screenshots, excluded from installs
├── CLAUDE.md                         # Conventions and release process
├── SECURITY.md                       # Security policy
├── LICENSE
└── NOTICE
```

</details>

## Feedback

What do you still scroll back through chat to find? We’d love to hear about it. 

Send questions, bug reports, and plugin ideas to **hello [at] wewer.io**.

For bug reports, include your OS, Claude Code and plugin versions, steps to reproduce, and what you expected to happen.

**Forks are welcome.** The [development guide](progress-pane/#development) shows how to run and test your own changes. We use this repository to publish releases, so GitHub Issues are disabled and we don’t merge external pull requests.

Please report vulnerabilities privately by following our [security policy](SECURITY.md).

## License

Copyright © 2026 [Wewer Technologies Inc.](https://wewer.io) · [Apache License 2.0](LICENSE) · [Notice](NOTICE)
