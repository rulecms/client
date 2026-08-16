# Runbook: Version Bump and Release

Agent-facing runbook for releasing a new version of `@rulecms/client`.

## How to Invoke

The user invokes this runbook by saying something like:
- "Release a new version."
- "Bump the version and publish."
- "Use the version bump runbook."

## Phase 1 — Verify the Work

All gates must pass before anything else:

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

(`release` / `verify` run these four, then `release` publishes.) Run
`npm run build` with `required_permissions: ["all"]` — see
`.cursor/rules/never-build-in-sandbox.mdc`.

If any gate fails, fix the failures first.

## Phase 2 — User Review Gate (MANDATORY)

**STOP. Present a clear summary of all changes to the user and wait for
explicit approval before committing.**

## Phase 3 — Commit

After explicit user approval:

```bash
git add <files>
git commit -m "<message>"
```

## Phase 4 — Bump the Version

| Change type | Command | Example |
|---|---|---|
| Bug fix, no API change | `npm run version:patch` | 0.3.0 → 0.3.1 |
| New feature, backward compatible | `npm run version:minor` | 0.3.0 → 0.4.0 |
| Breaking change | `npm run version:major` | 0.3.0 → 1.0.0 |

`npm version` creates the version commit and git tag automatically.

## Phase 5 — Release (agent pushes the version tag)

Do **not** run `npm run release` or `npm publish` locally. GitHub Actions
publishes via trusted publishing when a `v*` tag is pushed
(`.github/workflows/publish.yml`).

```bash
git push && git push --tags
```

Poll until `npm view @rulecms/client version` matches the tag. If it does not
appear, check [client Actions](https://github.com/rulecms/client/actions)
and stop.

---

## Hard Rules

1. Never skip the user review gate.
2. Never run `npm run release` or `npm publish` locally after trusted
   publishing is configured.
3. Never bump the version before the commit of the actual changes.
4. After the version bump, push the branch and the version tag.
5. Wait until `npm view` shows the new version before depending on it.

## Quick Reference

```bash
npm test && npm run lint && npm run typecheck && npm run build
# → user review → git commit
npm run version:patch | version:minor | version:major
git push && git push --tags
# → wait for: npm view @rulecms/client version
```
