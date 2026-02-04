# Automated Release Pipeline & Contribution Guide

This repository utilizes a strict **Semantic Versioning** and **Automated Release** pipeline driven by [Conventional Commits](https://www.conventionalcommits.org/).

By following specific commit message formats, we automate:

1. Version bumping (`major.minor.patch`).
2. Changelog generation.
3. Git Tag creation.
4. GitHub Release publishing.
5. Synchronization between Staging (`preview`) and Production (`main`).

---

## 1. The Golden Rule: Conventional Commits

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

---

## 2. GitHub Setup (Cloud Configuration)

Before touching the code, the GitHub repository must be configured to allow the automation to run.

### Step 1: Create the "Bot" Token

The default `GITHUB_TOKEN` cannot trigger other workflows (to prevent infinite loops). We need a Personal Access Token (PAT).

1. Go to **GitHub Settings** → **Developer Settings** → **Personal Access Tokens (Tokens (classic))**.
2. Generate a new token with the following scopes:
    * `repo` (Full control of private repositories)
    * `workflow` (Update GitHub Action workflows)
3. Copy the token string.
4. Go to **Repository Settings** → **Secrets and variables** → **Actions**.
5. Create a **New Repository Secret** named: `RELEASE_PLEASE_TOKEN`.

### Step 2: Configure Workflow Permissions

The Actions need permission to write to the repository and open Pull Requests.

1. Go to **Repository Settings** → **Actions** → **General**.
2. Scroll to **Workflow permissions**.
3. Select **Read and write permissions**.
4. Check the box: **Allow GitHub Actions to create and approve pull requests**.
5. Click **Save**.

### Step 3: Initialize Branches

The pipeline relies on `preview` existing.

```bash
# Ensure you are on main (latest production state)
git checkout main

# Create the preview branch
git checkout -b preview

# Push to origin
git push -u origin preview
```

### Step 4: Branch Protection

1. Go to **Repository Settings** → **Branches**.
2. Add a rule for `preview`:
    * Require Pull Requests before merging.
    * (Optional) Require status checks to pass.
3. Add a rule for `main`:
* **Lock this branch** (read-only) or Restrict pushes to only specific people/bots.
* Since releases are automated via PRs from `preview`, humans should rarely push directly to `main`.

### Step 5: Configure Pull Request Settings

We need to ensure the automated changelogs are preserved in the git history and that our long-lived branches aren't accidentally deleted.

1. Go to **Repository Settings** → **General**.
2. Scroll down to the **Pull Requests** section.
3. **Merge Commit Message:** Under "Allow merge commits", change the dropdown from "Default message" to **"Default to pull request title and description"**.
    * *Why?* This ensures the rich Changelog generated by the bot in the PR body is included in the commit history when merging.
4. **Preserve Branches:** Ensure **"Automatically delete head branches"** is **UNCHECKED**.
    * *Why?* When `preview` is merged into `main`, `preview` is considered the "head branch". If this setting is on, GitHub will delete your staging branch (`preview`) immediately after the release, breaking the pipeline.

---

## 3. Local Setup (IDE Exercises)

These steps configure your local environment to enforce conventions and establish the release rules.

### Step 1: Install Dev Dependencies

We use `husky` and `commitlint` to force every `git commit` to adhere to the Conventional Commits standard locally.

```bash
npm install --save-dev @commitlint/{config-conventional,cli} husky
```

### Step 2: Configure commitlint

Create a `commitlint.config.js` file in the root:

```javascript
module.exports = { extends: ['@commitlint/config-conventional'] };
```

### Step 3: Configure Husky Hooks

Initialize husky and add a hook to check messages before committing:

```bash
# Initialize Husky (creates .husky/ directory)
npx husky init

# Create the commit-msg hook
echo "npx --no -- commitlint --edit \$1" > .husky/commit-msg
```

*Test:* `git commit -m "bad message"` will fail. `git commit -m "feat: good message"` will pass.

### Step 4: Configure Release Rules

Create `release-please-config.json` in the root. This controls how the bot bumps versions.

```json
{
  "packages": {
    ".": {
      "bump-minor-pre-major": true,
      "bump-patch-for-minor-pre-major": true,
      "changelog-path": "CHANGELOG.md",
      "include-component-in-tag": false,
      "include-v-in-tag": false,
      "pull-request-title-pattern": "chore(preview): build release ${version}",
      "release-type": "node"
    }
  },
  "$schema": "https://raw.githubusercontent.com/googleapis/release-please/main/schemas/config.json"
}
```

### Step 5: Configure Release State

Create `.release-please-manifest.json` in the root. Set this to your current production version.

```json
{
  ".": "0.1.0"
}
```

---

## 4. Workflow Setup (The Engine)

The pipeline is controlled by three workflow files in `.github/workflows/`.

### `01-build-release.yml` (The Brain)

Runs on `preview`. This is where the logic lives.

* **Job 1 (`build-release`):** Uses `release-please` to scan history and draft the Release PR.
* **Job 2 (`merge-release`):** Runs *only* when the Release PR is merged. It creates the GitHub Release and applies the tag to `preview`.
* **Job 3 (`request-release`):** Extracts the new version number using `jq` and opens a PR to promote code to `main`.

### `02-tag-release.yml` (The Mirror)

Runs on `main`.

* Since the tag was originally created on `preview`, this action forces the Git Tag to move from the `preview` commit hash to the `main` commit hash.
* This ensures that if a user downloads "Source Code (zip)" from the Releases page, they get the `main` branch code.

### `03-sync-release.yml` (The Loop)

Runs on `main`.

* After a successful deployment to `main`, this action opens a PR from `main` -> `develop` (or `dev`).
* This ensures the `CHANGELOG.md` and `package.json` updates propagate back to the development environment.

---

## 5. Branching Strategy (The Execution Flow)

We operate on a modified GitFlow optimized for automated releases.

1. **Develop:** Create a feature branch from `develop` (or `preview`). Commit using Conventional Commits.
2. **Merge to Preview:** Open a Pull Request from `feat/my-feature` -> `preview`.
3. **The Draft (Action 01):**
    * Google's `release-please` bot scans the commits on `preview`.
    * It calculates the next version (e.g., `1.1.0`).
    * It opens a special PR: **`chore(preview): build release 1.1.0`**.
4. **The Release (Action 01):**
    * When a maintainer merges the "build release" PR, the bot creates a Git Tag (e.g., `1.1.0`) on `preview`.
    * A new PR is automatically opened to merge `preview` -> `main`.
5. **Production (Action 02):**
    * Merging to `main` triggers a "Tag Mirror" action, forcing the `1.1.0` tag to point to the `main` commit, ensuring Production releases point to the Production branch code.
6. **Sync (Action 03):**
    * `main` automatically opens a PR back to `develop` to ensure the changelog and version number are synchronized across the board.

---

## 6. Troubleshooting

**Q: The "Build Release" PR isn't appearing.**

* Did you use Conventional Commits (e.g., `feat:`)?
* Check the Actions tab for `01-build-release.yml`.
* Ensure `.release-please-manifest.json` matches the version in `package.json`.

**Q: The release happened, but `main` wasn't tagged.**

* Check `02-tag-release.yml`.
* Ensure the `RELEASE_PLEASE_TOKEN` (or the bot user) has `contents: write` permissions.
* You can manually run the `tag-release` workflow via the Actions tab.

**Q: I merged a `feat`, but the version didn't bump.**

* Was the feature merged into `preview`?
* Wait. The bot sometimes takes 2-3 minutes to run the scan and open the PR.
