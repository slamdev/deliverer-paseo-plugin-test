# CLAUDE.md

- **No dependencies**: Node's own modules are enough for a tool this small.
- **Every change of behaviour has a test** in `test/`, run with `npm test`. The commands are tested through `src/cli.js`,
  as a user runs them.
- **The README shows every command.** A change to a command changes it too.
- **A pull request stays a draft until its checks are green** on the latest commit. Only then is it marked ready for
  review.

## Agent skills

### Issue tracker

Issues, specs and tickets are GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Every triage role has a label of its own name. See `docs/agents/triage-labels.md`.

### Domain docs

One `GLOSSARY.md` at the root, and ADRs in `docs/adr/`. See `docs/agents/domain.md`.
