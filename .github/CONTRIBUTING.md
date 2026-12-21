# Contributing Guidelines

Thanks for contributing to this repository.

## Branching and Release Flow

This repository uses a three-branch flow:

1. Create feature/fix branches from `develop`.
2. Open contributor PRs into `preview`.
3. Workflow `01-build-release.yml` prepares a release PR and retargets it to `main`.
4. Merge the release PR on `main` to publish release artifacts via `02-publish-release.yml`.
5. Merge the automated sync PR from `main` back to `develop` (created by `03-sync-release.yml`).

Release PR titles follow the configured pattern:

- `chore(main): production release <version>`

## Issues

Issues are organized the same way in every repository:

- **Type** says what kind of work it is: Bug, Feature, or Task. The issue forms set it.
- **Priority** is an issue field: Urgent, High, Medium, or Low. Set it in the sidebar when triaging.
- **Effort** is an optional issue field: High, Medium, or Low.
- **Labels** cover everything else, such as `security`, `blocked`, or `area: <name>`. Don't add labels for type or priority.

New issues start with the `triage` label. Remove it once the type and priority are set. Close duplicates and declined issues with GitHub's close reasons.

The standard labels are listed in `.github/labels.json`. Add a project's own labels, such as its areas, to `projectLabels` there, then run `node scripts/setup-repo.mjs`.

## Commit Message Rules

Commit messages are validated by `commitlint` through `.husky/commit-msg`.

Use Conventional Commit format:

```text
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

Common types:

- `feat`, `fix`, `perf` (can trigger releases)
- `docs`, `style`, `refactor`, `test`, `chore`
- `config`, `build`, `ci`, `db`, `init`, `revert`

For major releases, include `BREAKING CHANGE:` in the footer or use `!` after the type.

## Local Setup

```bash
npm install
```

This also installs the Git hook that checks commit messages.

## Pull Requests

- Keep PRs focused and small when possible.
- Use `.github/PULL_REQUEST_TEMPLATE.md`.
- Update docs when behavior, setup, or workflow expectations change.

## Code of Conduct

By participating, you agree to uphold `.github/CODE_OF_CONDUCT.md`.
