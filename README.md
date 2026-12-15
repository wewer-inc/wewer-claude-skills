# wewer-claude-skills

Claude Code skills and mods we use, kept under version control and released by tag. The repo is a Claude Code **marketplace**, so each item installs in one line.

## What's here

| Plugin | Kind | What it does | Latest |
| --- | --- | --- | --- |
| [`progress-pane`](progress-pane/) | Mod (side pane) | Shows plan progress, open questions, session usage and system load beside the chat | `progress-pane--v1.0.0` |

Each folder has its own README covering setup and usage.

## Installing

At the prompt of a Claude Code terminal session:

```
/plugin install <plugin> --marketplace wewer-inc/wewer-claude-skills
```

For example, `/plugin install progress-pane --marketplace wewer-inc/wewer-claude-skills`. Answer `y` to add the marketplace (first time only), then press Enter for user scope. From a shell, use `claude plugin install <plugin> --marketplace wewer-inc/wewer-claude-skills`.

**The repo is private.** You need read access to it on GitHub, and git on your machine must already reach github.com without prompting: an SSH key, or `gh auth login` then `gh auth setup-git`.

To get updates:

```sh
claude plugin marketplace update wewer-claude-skills
claude plugin update <plugin>
```

## Repo layout

```
.claude-plugin/marketplace.json   lists every plugin in this repo
<plugin>/                         one folder per skill or mod
  .claude-plugin/plugin.json      its name and version
  README.md                       its install and usage notes
  ...
```

A new skill or mod gets its own folder and an entry in `.claude-plugin/marketplace.json`:

```json
{ "name": "<plugin>", "source": "./<plugin>", "description": "<one line>" }
```

## Versions and releases

- Each plugin is versioned on its own, in `<plugin>/.claude-plugin/plugin.json` (`"version"`), using [semver](https://semver.org):
  - patch (`1.0.1`): fixes
  - minor (`1.1.0`): new features that don't break existing use
  - major (`2.0.0`): changes that break existing use
- A release is an annotated git tag named `<plugin>--v<version>`, e.g. `progress-pane--v1.0.0`. This is Claude Code's own convention; `claude plugin tag` creates and checks it.
- `main` always holds the latest work and may be ahead of the last tag. Installs follow `main`.

### Releasing a change

```sh
# 1. make the change, then check it
claude plugin test <plugin>
claude plugin validate .            # checks the marketplace and every plugin

# 2. bump "version" in <plugin>/.claude-plugin/plugin.json, update the
#    "Latest" column above, and commit
git commit -am "<plugin>: <what changed> (v1.0.1)"
git push origin main

# 3. tag and push the release (refuses if the tree has uncommitted changes)
claude plugin tag <plugin> --push
```

## For agents working in this repo

- Read the plugin's README before changing it. It describes the plugin's contract, such as the plan file format for `progress-pane`.
- After every change, run `claude plugin test <plugin>` and `claude plugin validate .`. Report failures; don't skip them.
- Keep each plugin's README in step with its behaviour. When they change, update the field reference, install steps and the "Latest" column above.
- A new plugin needs its folder, a `plugin.json` with `name`, `version`, `description` and `author`, a README with the install line, and an entry in `.claude-plugin/marketplace.json`.
- Bump versions and tag only when the user asks for a release. Don't push tags on your own.
- Don't commit generated files. `.claude-plugin/types/` is ignored.
