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
    * Because the sync workflow updates `preview` with a standard non-force fast-forward `git push` after an ancestry check, explicitly allow the automation actor (for example, your GitHub Actions app/bot) to bypass this rule for `preview`.
      * *Why?* Without that bypass/allow-list entry, GitHub will reject the workflow's direct push whenever "Require Pull Requests before merging" is enabled. With the bypass in place, you keep normal branch protections for humans while still allowing the controlled sync job to keep `preview` aligned with `main` when it is legitimately behind.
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

#### 2a. Create `commitlintrc.json` file in the root:

```json
{
  "extends": ["./commitlint.config.mjs"]
}
```

#### 2b. Create a `commitlint.config.mjs` file in the root:

```javascript
// commitlint.config.mjs
const CommitsConfiguration = {
    // ------------------------------------------------------------------
    // Extends
    // ------------------------------------------------------------------
    // Inherit the standard configuration from Conventional Commits.
    // This provides a baseline set of rules (e.g., subject-case, body-max-line-length)
    // so we don't have to define everything from scratch.
    extends: ['@commitlint/config-conventional'],

    // ------------------------------------------------------------------
    // Rules
    // ------------------------------------------------------------------
    // Override or extend specific rules to customize validation logic.
    rules: {
        // Rule: 'type-enum'
        // Purpose: Defines the allowed "types" at the start of a commit message.
        // Format: <type>(<scope>): <subject>
        // Example: "feat(auth): add login support"
        'type-enum': [
            // Level [0..2]: 0 = Disable, 1 = Warning, 2 = Error
            2,
            // Applicability: 'always' enforces the rule, 'never' inverts it.
            'always',
            // The array of allowed values for <type>
            [
                // --- Standard Conventional Commits Types ---
                'feat',     // Features: A new feature (triggers MINOR version bump)
                'fix',      // Bug Fixes: A bug fix (triggers PATCH version bump)
                'docs',     // Documentation: Documentation only changes
                'style',    // Styles: Changes that do not affect the meaning of the code (white-space, formatting, etc)
                'refactor', // Refactor: A code change that neither fixes a bug nor adds a feature
                'test',     // Tests: Adding missing tests or correcting existing tests
                'chore',    // Chores: Other changes that don't modify src or test files

                // --- Custom Types ---
                'config',   // Configuration: Changes to internal configuration files (e.g., .idea, .vsconfig, .editorconfig)
                'perf',     // Performance: A code change that improves performance
                'build',    // Build: Changes that affect the build system or external dependencies (npm, webpack, etc.)
                'ci',       // CI: Changes to our CI configuration files and scripts (GitHub Actions, etc.)
                'db',       // Database: Database related changes (migrations, schema updates)
                'init',     // Init: Initial commit or project initialization
                'revert',   // Revert: Reverts a previous commit
            ],
        ],
    },
};

export default CommitsConfiguration;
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
      "pull-request-title-pattern": "chore(main): production release ${version}",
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
* **Step: Retargeting:** Once the PR is created, a script immediately edits the Pull Request to target `main` instead of `preview`.
* **Result:** A pending PR titled `chore(main): production release 1.x.x` that is ready to merge into Production.

### `02-publish-release.yml` (The Publisher)

Runs on `main`.

* **Trigger:** Runs specifically when a Pull Request is **closed** (merged) on `main`.
* **Action:** It detects the release commit, creates the official Git Tag (e.g., `1.1.0`), and publishes the GitHub Release.

### `03-sync-release.yml` (The Loop)

Runs on `main`.

* **Trigger:** Runs after a successful merge to `main`.
* **Action 1:** Opens a PR from `main` -> `develop`.
* **Purpose:** Ensures the `CHANGELOG.md` and `package.json` updates propagate back to the development environment, keeping all branches in sync.
* **Action 2:** Fast-forwards `preview` to `main` after verifying `preview` is a strict ancestor of `main`.
* **Purpose:** Prevents false-positive PR review flags. Without this step, feature PRs opened from `develop` into `preview` would appear to modify `CHANGELOG.md` and `package.json` even though the feature code never touched those files — because `preview` was behind `main`'s release commit.
* **Safety:** Before touching `preview`, the workflow runs `git merge-base --is-ancestor origin/preview origin/main`. If `preview` has diverged or is ahead of `main` (i.e., it contains commits not present in `main`), the push is skipped and the workflow fails visibly so the divergence can be resolved manually. The update itself uses a normal non-force `git push`, so no force-push exemption is needed for routine operation.

---

## 5. Branching Strategy (The Execution Flow)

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
    * `preview` is fast-forwarded to `main`'s HEAD — but only after confirming `preview` is a strict ancestor of `main`. If `preview` has diverged, the workflow fails and requires manual resolution before the fast-forward can proceed.

---

## 6. Troubleshooting

**Q: `sync-release` failed with "'preview' is not a strict ancestor of 'main'".**

* `preview` contains commits that are not in `main` — it has either diverged or moved ahead of `main` outside of the normal release flow.
* Inspect the divergence: `git log origin/main..origin/preview` will list the extra commits on `preview`.
* Common causes: a direct push to `preview`, a manually merged PR that bypassed the release flow, or a reverted release commit.
* Resolve by either cherry-picking the extra commits into a proper feature PR, or (as an exceptional manual recovery path) resetting `preview` to `main` if the commits are no longer needed: `git push origin origin/main:refs/heads/preview --force-with-lease`.
* Once `preview` is back in line with `main`, do not use **Actions → sync-release → Run workflow** as a retry path. Instead, let `03-sync-release.yml` run again from the normal release flow on the next merged release PR into `main`, or trigger the equivalent sync steps manually if you need the branches aligned immediately.

**Q: The "Build Release" PR isn't appearing.**

* Did you use Conventional Commits (e.g., `feat:`)?
* Check the Actions tab for `01-build-release.yml`.
* Ensure `.release-please-manifest.json` matches the version in `package.json`.

**Q: The release happened, but `main` wasn't tagged.**

* Check `02-publish-release.yml`.
* Ensure the `RELEASE_PLEASE_TOKEN` (or the bot user) has `contents: write` permissions.
* Ensure you merged the PR into `main` and not `preview`.

**Q: I merged a `feat`, but the version didn't bump.**

* Was the feature merged into `preview`?
* Wait. The bot sometimes takes 2-3 minutes to run the scan and open the PR.

---

### 🛠️ Contributing

I appreciate contributions! To keep the codebase maintainable, I ask that you follow [these standards](.github/CONTRIBUTING.md).
