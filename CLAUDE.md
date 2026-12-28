# CLAUDE.md

- **No dependencies**: Node's own modules are enough for a tool this small.
- **Every change of behaviour has a test** in `test/`, run with `npm test`. The commands are tested through `src/cli.js`,
  as a user runs them.
- **The README shows every command.** A change to a command changes it too.

## Pull requests

- **Reviews**: a comment that says `/review` asks the review bot for a review. It is a service outside this repository,
  answers as `github-actions[bot]` within some minutes, and also comments without being asked.
- **Replies to comments**: an agent posts one only once its user has approved it.

## Agent skills

### Issue tracker

Issues, specs and tickets are GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Every triage role has a label of its own name. See `docs/agents/triage-labels.md`.

### Domain docs

One `GLOSSARY.md` at the root, and ADRs in `docs/adr/`. See `docs/agents/domain.md`.
