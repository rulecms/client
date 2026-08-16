# Claude Code Settings for @rulecms/client

## Code Review Before Commit

**CRITICAL**: ALWAYS ask the user to review code changes BEFORE running `git commit`.
- Present a clear summary of all changes made
- Wait for explicit user approval before proceeding with git commit
- Never commit without user review and approval

## Version Bump and Release

**CRITICAL**: When releasing a new version, strictly follow
`__docs__/RUNBOOK_version-bump-and-release.md`. Key rules:
- Always get user review and approval BEFORE committing
- Use `npm run version:patch|minor|major` per semantic versioning
- NEVER run `npm run release` or `npm publish` locally — push the `v*` tag
  and wait for GitHub Actions (trusted publishing) to put the version on npm

## Code Validation

- `npm test`
- `npm run lint`
- `npm run typecheck`
- `npm run build`

### Never run a build inside the agent sandbox

Always pass `required_permissions: ["all"]` for `npm run build`,
`npm run verify`, or `npm run release`. Full write-up:
`.cursor/rules/never-build-in-sandbox.mdc`.
