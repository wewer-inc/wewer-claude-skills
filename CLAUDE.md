# wewer-claude-skills

A Claude Code plugin marketplace, published by Wewer Technologies Inc. under Apache 2.0. The repo is public and read-only to outsiders. See README.md for layout, install and release steps.

## Rules for agents

- Read a plugin's README before changing the plugin. It is that plugin's contract: the plan file format for `progress-pane`, for example.
- After every change, run `claude plugin test <plugin>` and `claude plugin validate .` from the repo root. Report failures; never skip them.
- Keep docs in step with behaviour: the plugin's README, the Plugins table in README.md, and `.claude-plugin/marketplace.json`.
- A new plugin needs its own folder; a `.claude-plugin/plugin.json` with `name`, `version`, `description`, `author`, `license: "Apache-2.0"` and `homepage`; a README in the same shape as `progress-pane/README.md`; tests; and an entry in `.claude-plugin/marketplace.json`.
- Bump a version and tag a release (`claude plugin tag <plugin> --push`) only when the user asks for one. Release tags are protected and can't be moved or deleted, so never tag speculatively.
- `main` can't be force-pushed. Never rewrite published history.
- Commit with the GitHub private email set in this repo's git config. Never put a personal email address, client-specific details or proprietary code in a commit or file.
- Write the contact address only as `hello [at] wewer [dot] io`, never in plain form, to keep it away from scrapers.
- Don't commit generated files. `.claude-plugin/types/` is ignored.
