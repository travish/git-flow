# 🛠️ Contributing Guidelines

We love contributions! To keep the codebase maintainable, we ask that you follow these standards.

## 🌿 Branching Strategy

We operate on a modified GitFlow optimized for automated releases.

1. **Develop:** Create a feature branch from `develop`. Commit using Conventional Commits.
2. **Merge to Preview:** Open a Pull Request from `feat/my-feature` -> `preview`.
3. **The Draft (01-build-release.yml):**
    * Google's `release-please` bot scans the commits on `preview`.
    * It calculates the next version (e.g., `1.1.0`).
    * It opens a special PR: **`chore(main): build release 1.1.0`**.
    * In an isolated step, we automatically retarget the release PR from `preview` into `main`.
4. **The Release (02-publish-release.yml):**
    * When a maintainer merges the "build release" PR into `main`, Google's `release-please` bot wakes up.
    * The bot creates a Git Tag (e.g., `1.1.0`) on `main`.
    * The bot publishes a Release (e.g., `1.1.0`) pointing to `main`.
5. **Sync (03-sync-release.yml):**
    * `main` automatically opens a PR back to `develop` to ensure the changelog and version number are synchronized across the board.

## 💬 Commit Message Format

Every commit message determines the future of the software version. We use the Angular convention.

### Format

```text
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

### Commit Types

| Type         | Triggers Release? | Description                                                                               |
|--------------|-------------------|-------------------------------------------------------------------------------------------|
| **feat**     | **YES (Minor)**   | Features: A new feature                                                                   |
| **fix**      | **YES (Patch)**   | Bug Fixes: A bug fix                                                                      |
| **perf**     | **YES (Patch)**   | Performance: A code change that improves performance                                      |
| **docs**     | No                | Documentation: Documentation only changes                                                 |
| **style**    | No                | Styles: Changes that do not affect the meaning of the code (white-space, formatting, etc) |
| **refactor** | No                | Refactor: A code change that neither fixes a bug nor adds a feature                       |
| **test**     | No                | Tests: Adding missing tests or correcting existing tests                                  |
| **chore**    | No                | Chores: Other changes that don't modify src or test files                                 |
| **build**    | No                | Build: Changes that affect the build system or external dependencies (npm, webpack, etc.) |
| **ci**       | No                | CI: Changes to our CI configuration files and scripts (GitHub Actions, etc.)              |
| **db**       | No                | Database: Database related changes (migrations, schema updates)                           |
| **init**     | No                | Init: Initial commit or project initialization                                            |
| **revert**   | No                | Revert: Reverts a previous commit                                                         |

### Breaking Changes

To trigger a **MAJOR** version bump (e.g., `1.0.0` -> `2.0.0`), add `BREAKING CHANGE:` in the footer or append a `!` after the type.

> `feat!: remove support for node 12`

## 🧪 Development Workflow
1. **Fork/Clone** the repository.
2. **Install Dependencies:** `npm install` (or your relevant command).
3. **Create a Branch:** `git checkout -b feat/my-new-feature`.
4. **Pass Tests:** Ensure `npm test` passes before committing.
5. **Open a PR:** Use the provided PR template.

## ⚖️ Code of Conduct
By participating, you agree to uphold [our standards of professional and respectful communication](.github/CODE_OF_CONDUCT.md).
