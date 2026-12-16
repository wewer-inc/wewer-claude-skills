# wewer-claude-skills

A Claude Code plugin marketplace, published by Wewer Technologies Inc. under Apache 2.0. The repo is public and read-only to outsiders. See README.md for layout and install steps; release steps are below.

## Rules for agents

- Read a plugin's README before changing the plugin. It is that plugin's contract: the plan file format for `progress-pane`, for example.
- After every change, run `claude plugin test <plugin>`, `claude plugin validate .` and `npx -p typescript tsc -p <plugin>` from the repo root. Report failures; never skip them. The type-check needs the types Claude Code writes once it has loaded the plugin.
- Keep docs in step with behaviour: the plugin's README, the Plugins table in README.md, and `.claude-plugin/marketplace.json`.
- A new plugin needs its own folder; a `.claude-plugin/plugin.json` with `name`, `version`, `description`, `author`, `license: "Apache-2.0"` and `homepage`; a README in the same shape as `progress-pane/README.md`; a `CHANGELOG.md`; tests; and an entry in `.claude-plugin/marketplace.json`.
- Bump a version and tag a release (`claude plugin tag <plugin> --push`) only when the user asks for one. Release tags are protected and can't be moved or deleted, so never tag speculatively.
- `main` can't be force-pushed. Never rewrite published history.
- Commit with the GitHub private email set in this repo's git config. Never put a personal email address, client-specific details or proprietary code in a commit or file.
- Write the contact address only as `hello [at] wewer [dot] io`, never in plain form, to keep it away from scrapers.
- Don't commit generated files. `.claude-plugin/types/` is ignored.
- Screenshots live in `assets/<plugin>/`, never inside the plugin's folder, so installs stay small. Use only made-up sample data in them: no real projects, people, clients, hashes or paths.
- Don't use em dashes in docs; use a hyphen or rephrase.

## Releasing

Every plugin follows [semantic versioning](https://semver.org) on its own. Its version lives in `<plugin>/.claude-plugin/plugin.json`.

| Change                          | Bump  | Example           |
| ------------------------------- | ----- | ----------------- |
| Bug fix                         | patch | `1.0.0` → `1.0.1` |
| New feature, nothing breaks     | minor | `1.0.0` → `1.1.0` |
| Change that breaks existing use | major | `1.0.0` → `2.0.0` |
| Pre-release, not yet stable     | `-beta.N` | `2.0.0-beta.1` → `2.0.0-beta.2` → `2.0.0` |

A release is an annotated tag named `<plugin>--v<version>` on the commit that set that version. Release tags are protected: once pushed they can't be moved or deleted.

```bash
claude plugin test <plugin>         # run the plugin's tests
claude plugin validate .            # validate the marketplace and every plugin
npx -p typescript tsc -p <plugin>   # type-check
gitleaks git --redact .             # no secrets in any commit
semgrep scan --metrics=off --config p/typescript --config p/javascript \
  --config p/nodejs --config p/security-audit --config p/secrets <plugin>   # static analysis
# bump "version" in <plugin>/.claude-plugin/plugin.json and the Plugins table in README.md,
# and add the release to <plugin>/CHANGELOG.md
git commit -am "<plugin>: <what changed> (vX.Y.Z)"
git push origin main
claude plugin tag <plugin> --push   # creates and pushes <plugin>--vX.Y.Z
```
