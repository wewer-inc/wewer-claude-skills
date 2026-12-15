# wewer-claude-skills

Claude Code skills and mods we use, kept under version control and released by tag.

## What's here

| Folder | Kind | What it does | Latest |
| --- | --- | --- | --- |
| [`progress-pane/`](progress-pane/) | Mod (side pane) | Shows plan progress, open questions, session usage and system load beside the chat | `progress-pane-v1.0.0` |

Each folder has its own README with install steps and usage.

## Using one

1. Clone the repo:

   ```sh
   gh repo clone wewer-inc/wewer-claude-skills
   ```

2. Follow the **Install** section of that folder's README.
3. To stay on a released version, check out its tag (`git checkout progress-pane-v1.0.0`). To track the latest work, stay on `main` and `git pull`.

## Versions and releases

- Each skill or mod is versioned on its own, in `<folder>/.claude-plugin/plugin.json` (`"version"`), using [semver](https://semver.org):
  - patch (`1.0.1`): fixes
  - minor (`1.1.0`): new features that don't break existing use
  - major (`2.0.0`): changes that break existing use
- A release is an annotated git tag named `<folder>-v<version>`, e.g. `progress-pane-v1.0.0`, on the commit that set that version.
- `main` always holds the latest work and may be ahead of the last tag.

### Releasing a change

```sh
# 1. make the change, then check it
claude plugin test <folder>
claude plugin validate <folder>

# 2. bump "version" in <folder>/.claude-plugin/plugin.json and commit
git commit -am "<folder>: <what changed> (v1.0.1)"

# 3. tag the release and push
git tag -a <folder>-v1.0.1 -m "<folder> 1.0.1"
git push origin main <folder>-v1.0.1
```

## For agents working in this repo

- Read the folder's README before changing it. It describes the item's contract, such as the plan file format for `progress-pane`.
- Run `claude plugin test <folder>` and `claude plugin validate <folder>` after every change. Report failures; don't skip them.
- Keep each folder's README in step with its behaviour. Update the field reference, install steps and the "Latest" column above when they change.
- Bump the version and tag only when the user asks for a release. Don't push tags on your own.
- Don't commit generated files. `.claude-plugin/types/` is ignored.
