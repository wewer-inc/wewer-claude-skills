# Security Policy

## Scope

**In scope:** vulnerabilities in the plugins this repository ships: their hooks, the commands they run, the files they read or write, and anything else in their code.

**Out of scope:** vulnerabilities in Claude Code itself. Report those to [Anthropic](https://www.anthropic.com/responsible-disclosure-policy).

## How we check our code

Before every release, each plugin goes through:

- its own tests, and Claude Code's plugin validation;
- a TypeScript type-check in strict mode;
- [gitleaks](https://github.com/gitleaks/gitleaks) over the whole history, for secrets;
- [Semgrep](https://semgrep.dev) static analysis with its TypeScript, JavaScript, Node.js, security-audit and secrets rules.

GitHub's secret scanning and push protection run on every push. The plugins have no third-party dependencies, so there is no supply chain to audit: they run only on Claude Code's own runtime.

## Supported versions

Only the latest release of each plugin receives fixes.

## Reporting a vulnerability

**Do not report security issues in public**, including in a fork or a pull request.

Email **hello [at] wewer [dot] io** with:

- A description of the issue and its potential impact
- Which plugin and version it affects
- Steps to reproduce or a proof of concept, if you have one
- Any suggested remediation

We will acknowledge receipt within **72 hours**. Confirmed issues are resolved at our discretion based on severity and complexity; we do not commit to fixed timelines.

We appreciate responsible disclosure and will credit reporters in the release notes unless you prefer to remain anonymous.
