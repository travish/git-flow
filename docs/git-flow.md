# Release Guide

This repository uses **Semantic Versioning** and an automated release pipeline driven by [Conventional Commits](https://www.conventionalcommits.org/). Commit messages decide the next version, and the pipeline writes the changelog, tags the release, publishes it, and brings the branches back in line.

---

## 1. Conventional Commits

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
| **config**   | No                | Configuration: Changes to internal configuration files (e.g., .editorconfig)              |
| **build**    | No                | Build: Changes that affect the build system or external dependencies (npm, webpack, etc.) |
| **ci**       | No                | CI: Changes to our CI configuration files and scripts (GitHub Actions, etc.)              |
| **db**       | No                | Database: Database related changes (migrations, schema updates)                           |
| **init**     | No                | Init: Initial commit or project initialization                                            |
| **revert**   | No                | Revert: Reverts a previous commit                                                         |

### Breaking Changes

To trigger a **MAJOR** version bump (e.g., `1.0.0` -> `2.0.0`), add `BREAKING CHANGE:` in the footer or append a `!` after the type.

> `feat!: remove support for node 12`

Before version `1.0.0`, a breaking change bumps the **MINOR** version instead (`bump-minor-pre-major` in [`release-please-config.json`](../release-please-config.json)).

---

## 2. Setup

New projects made from the template get all of this from the steps in the template's README. This section explains what those steps do.

### Release token

The default `GITHUB_TOKEN` can't trigger other workflows, so the pipeline needs a Personal Access Token.

1. Go to **GitHub Settings** → **Developer Settings** → **Personal Access Tokens (Tokens (classic))**.
2. Generate a token with the `repo` and `workflow` scopes.
3. Save it as a repository secret. The command asks for the value:

```bash
gh secret set RELEASE_PLEASE_TOKEN
```

### Review token

`claude-code-review.yml` needs a token from your Claude subscription. Without it, the review check fails on every PR into `preview`.

1. Run `claude setup-token` and copy the token it prints.
2. Save it as a repository secret. The command asks for the value:

```bash
gh secret set CLAUDE_CODE_OAUTH_TOKEN
```

Reviews use the default model of Claude Code. To use another:

```bash
gh variable set CLAUDE_REVIEW_MODEL --body "<model>"
```

### Ollama key (optional)

`ollama-review.yml` runs only when you ask for it, so skip this if you don't use Ollama Cloud. Create a key in your Ollama account settings and save it:

```bash
gh secret set OLLAMA_API_KEY
```

Reviews use `glm-5.4`. To use another [cloud model](https://ollama.com/search?c=cloud) that supports tools:

```bash
gh variable set OLLAMA_REVIEW_MODEL --body "<model>"
```

### Gemini key (optional)

`gemini-review.yml` also runs only when you ask for it. Create a key in [Google AI Studio](https://aistudio.google.com/apikey) and save it:

```bash
gh secret set GEMINI_API_KEY
```

**Use a key from a project with billing turned on for private code.** Google may use what you send on the free tier to improve its products, but not what you send on the paid tier.

Reviews use `gemini-4-hydrogen`. To use another [model](https://ai.google.dev/gemini-api/docs/models):

```bash
gh variable set GEMINI_REVIEW_MODEL --body "<model>"
```

### Reviewer names (optional)

Without this, every reviewer posts as `github-actions`, and GitHub only counts the latest approval of an account. Give each one its own private GitHub App to get its own name, avatar and approval. An app works for all your repositories, so create it only once.

1. Create the app. Open this address with your user name and `claude`, `ollama` or `gemini` filled in. It asks only for write access to pull requests, which isn't enough to merge:

   ```text
   https://github.com/settings/apps/new?name=<you>-claude-review&url=https://github.com/<you>&public=false&webhook_active=false&pull_requests=write
   ```

2. On the app's page, copy the **Client ID**, upload a logo, and select **Generate a private key**, which downloads a file.
3. Under **Install App**, install it on the repositories it reviews.
4. In each of those repositories, save both values. Use `OLLAMA_` or `GEMINI_` for the others:

   ```bash
   gh variable set CLAUDE_REVIEWER_ID --body "<client ID>"
   gh secret set CLAUDE_REVIEWER_KEY < <downloaded file>.pem
   ```

5. Delete the downloaded file. You can generate another key at any time.

If the app can't sign in, the review is posted as `github-actions`.

### Repository settings

`node scripts/setup-repo.mjs` applies these. Add `--dry-run` to see the changes first. It is safe to run again.

| Setting | Why |
|---|---|
| `develop` and `preview` branches exist | The workflows depend on them. |
| Merge commits only, using the PR title and description | Puts the generated changelog in the merge commit. |
| Head branches are not deleted automatically | `preview` is the head branch of some PRs into `main` and must survive the merge. |
| Auto-merge is off | Only people merge pull requests. |
| GitHub Actions may create and approve pull requests | Workflow 03 opens the sync PR, and the reviewers [approve](#approvals). |
| Rulesets match `.github/rulesets.json` | Protects the three branches, as described below. Rulesets with other names are left alone. |
| Labels match `.github/labels.json` | Keeps issues the same across projects. GitHub's default type labels are deleted only if nothing uses them. |

Each long-lived branch has its own ruleset. All three block deletion and force pushes, and accept changes only through pull requests merged with a merge commit. No approval is required.

| Ruleset | Review threads must be resolved | Who can bypass it |
|---|---|---|
| `main` | Yes | Nobody |
| `preview` | Yes | Administrators |
| `develop` | No | Nobody |

`preview` also requires the `checks`, `workflows` and `pr-title / pr-title` checks to pass. `main` doesn't, because GitHub can hold checks on the release PR for approval. Add `ci.yml` and `pr-title.yml` to an older project before you apply these rulesets to it, or its PRs into `preview` can't be merged.

Administrators can bypass `preview` because workflow 03 pushes to it directly with your `RELEASE_PLEASE_TOKEN`. Without the bypass, that push fails after every release.

### Local setup

`npm install` also installs the Git hook that checks commit messages. These files control the rules:

| File | Controls |
|---|---|
| [`commitlint.config.mjs`](../commitlint.config.mjs) | Allowed commit types |
| [`.husky/commit-msg`](../.husky/commit-msg) | The Git hook |
| [`release-please-config.json`](../release-please-config.json) | How versions are bumped |
| [`.release-please-manifest.json`](../.release-please-manifest.json) | The current released version |

*Test:* `git commit -m "bad message"` will fail. `git commit -m "feat: good message"` will pass.

---

## 3. Workflows

The pipeline is controlled by the numbered workflow files in `.github/workflows/`. The others check and review pull requests, and watch the release token.

Except for `ci.yml`, these files are short. They say when to run, and call a shared workflow in the git-flow template that holds the steps, at a fixed release:

```yaml
uses: <owner>/git-flow/.github/workflows/shared-build-release.yml@4.0.0
```

* **To update:** change the release number in every file, in one PR into `preview`. Dependabot doesn't do this, because it can't read the private template.
* **To roll back:** change it back.
* **To add your own jobs:** put them in the short file, and use `needs` to run them before or after the shared job.
* **To stop using one:** delete its file.

### `01-build-release.yml` (The Brain)

Runs on `preview`. This is where the logic lives.

* **Job 1 (`build-release`):** Uses `release-please` to scan history and draft the Release PR.
* **Step: Check:** Fails if `release-please` used a different branch name than the workflow expects, which happens when the package name and repository name differ.
* **Step: Clean-up:** Removes changelog lines that point at merge commits, so each change is listed once.
* **Step: Retargeting:** Edits the Pull Request to target `main` instead of `preview`. On the next run it is pointed back at `preview` first, so `release-please` can find and update it.
* **Result:** A pending PR titled `chore(main): production release 1.x.x` that is ready to merge into Production.

### `02-publish-release.yml` (The Publisher)

Runs on `main`.

* **Trigger:** Runs specifically when a Pull Request is **closed** (merged) on `main`.
* **Action:** It detects the release commit, creates the official Git Tag (e.g., `1.1.0`), and publishes the GitHub Release.

### `03-sync-release.yml` (The Loop)

Runs on `main`.

* **Trigger:** Runs after a successful merge to `main`.
* **Action 1:** Opens a PR from `main` -> `develop`, unless one is open or `develop` is up to date. The workflow fails if the PR can't be created.
* **Purpose:** Ensures the `CHANGELOG.md` and `package.json` updates propagate back to the development environment, keeping all branches in sync.
* **Action 2:** Fast-forwards `preview` to `main` after verifying `preview` is a strict ancestor of `main`.
* **Purpose:** Prevents false-positive PR review flags. Without this step, feature PRs opened from `develop` into `preview` would appear to modify `CHANGELOG.md` and `package.json` even though the feature code never touched those files — because `preview` was behind `main`'s release commit.
* **Safety:** Before touching `preview`, the workflow runs `git merge-base --is-ancestor origin/preview origin/main`. If `preview` has diverged or is ahead of `main` (i.e., it contains commits not present in `main`), the push is skipped and the workflow fails visibly so the divergence can be resolved manually. The update itself uses a normal non-force `git push`, so no force-push exemption is needed for routine operation.

### `04-retarget-dependabot.yml` (The Redirect)

* **Trigger:** Dependabot opens or updates a PR into `main`.
* **Action:** Changes the PR's base branch to `preview`.
* **Purpose:** Sends dependency updates through the normal release flow. `target-branch` in `dependabot.yml` covers version updates only; GitHub always opens security updates against the default branch.
* **Note:** Dependabot still prepares security updates from `main`. If `preview` has changed the same dependencies since the last release, the PR can conflict or already be fixed there. A security alert stays open until the fix reaches `main`.

### `05-delete-merged-branch.yml` (The Broom)

* **Trigger:** Any PR is merged.
* **Action:** Deletes the PR's branch. You can bring it back with **Restore branch** on the PR.
* **Keeps:** `main`, `preview`, `develop`, release branches, branches changed since the merge, and branches that another open PR uses.
* **Note:** Leave GitHub's own "Automatically delete head branches" setting off. It could delete `preview` after a `preview` -> `main` merge.

### `06-hotfix.yml` (The Shortcut)

Gets an urgent fix into `main` without releasing what is waiting in `preview`. See [Hotfixes](#hotfixes).

* **Trigger:** A PR from a `hotfix/` branch into `main`.
* **While it is open:** Checks that it would release only the fix, as a patch version, and has Claude review it.
* **When it is merged:** Opens a Release PR for the fix alone.
* **Secrets:** `RELEASE_PLEASE_TOKEN` and `CLAUDE_CODE_OAUTH_TOKEN`

### `ci.yml` (The Gate)

* **Trigger:** Any PR is opened or updated.
* **Job 1 (`checks`):** Runs the `lint`, `typecheck`, `test` and `build` scripts from `package.json`, and skips any that don't exist.
* **Job 2 (`workflows`):** Checks the workflow files, and the shell code inside them, with `actionlint`.

### `pr-title.yml` (The Editor)

* **Trigger:** A PR into `preview` is opened, updated or renamed.
* **Action:** Checks the PR title against the commit message rules, because the title ends up in the merge commit.
* **Skips:** Dependabot and release PRs, whose titles are generated.

### `check-release-token.yml` (The Watchman)

* **Trigger:** Every Monday, or run by hand.
* **Action:** Fails if `RELEASE_PLEASE_TOKEN` is missing, rejected, unable to push, or within 21 days of expiring. Also fails 30 days before the Claude token expires. GitHub emails you when a scheduled run fails, depending on your notification settings.
* **Note:** Nobody can ask for the Claude token's expiry date. It lasts a year, so the check counts from the day you saved it. Save a new token right after you create it, or the date is off. A fine-grained `RELEASE_PLEASE_TOKEN` needs **Secrets: Read-only** to see that day. Without it, the check only shows a warning.

### `claude-code-review.yml` (The Reviewer)

* **Trigger:** A PR into `preview` is opened, updated or marked ready for review.
* **Action:** Claude reviews the change and starts a [review thread](#working-through-a-review) for each problem it finds. One summary comment on the PR is kept up to date. Claude can only read the code.
* **Skips:** Drafts, forks, Dependabot PRs (they don't receive repository secrets) and release PRs.
* **Note:** Findings don't fail the check, so read the comment before merging.

### Working through a review

Each finding is a thread on the lines it is about, with its severity and how to fix it. The `preview` ruleset blocks the merge until every thread is resolved, so settle each one:

* **Suggested change:** Select **Commit suggestion** to apply it, then resolve the thread.
* **Other fixes:** Push the fix. The next review doesn't resolve threads itself, but its summary lists those that look fixed.
* **Not a problem:** Reply with the reason and resolve the thread. Later reviews read the replies and don't raise it again.

A finding about lines the PR doesn't change is attached to a file instead, and shows its suggested code without the commit button.

### Approvals

Claude, Ollama and Gemini approve a PR when they find nothing new and every open thread looks fixed. You still resolve the threads and merge.

* **After a push:** The next Claude review withdraws all approvals of older commits. Add the label again to get a new one from Ollama or Gemini.
* **Names:** Each reviewer has its own entry once it has its [own GitHub App](#reviewer-names-optional). Until then they share `github-actions`, which shows only the latest approval.
* **No merging:** The reviewers and their apps have no write access to the code, auto-merge is off, and no rule asks for an approval. An approval therefore never merges or unblocks anything.
* **Copilot:** Only comments unless you turn on **Allow Copilot to approve pull requests** in the repository's settings, under Copilot → Code review. Leave **Allow Copilot approvals to count toward merge requirements** off.

### `ollama-review.yml` (The Second Opinion)

* **Trigger:** You add the `ollama-review` label to a PR into `preview`.
* **Action:** An Ollama Cloud model reviews the change and starts [review threads](#working-through-a-review), as Claude does. The label is then removed, so add it again for another review.
* **Limits:** The model can only read files. Forks are skipped.
* **Note:** The code is sent to Ollama, and each review uses your Ollama credits.

### `gemini-review.yml` (The Third Opinion)

* **Trigger:** You add the `gemini-review` label to a PR into `preview`.
* **Action:** A Gemini model reviews the change and starts [review threads](#working-through-a-review). The label is then removed, so add it again for another review.
* **Secrets:** `GEMINI_API_KEY`
* **Note:** The code is sent to Google, and each review is billed to your Gemini API project.

---

## 4. Branching Strategy

We operate on a modified GitFlow optimized for automated releases.

1. **Develop:** Create a feature branch from `develop`. Commit using Conventional Commits.
2. **Merge to Preview:** Open a Pull Request from `feat/my-feature` -> `preview`.
3. **The Draft (01-build-release.yml):**
    * Google's `release-please` bot scans the commits on `preview`.
    * It calculates the next version (e.g., `1.1.0`).
    * It opens a special PR: **`chore(main): production release 1.1.0`**.
    * In an isolated step, we automatically retarget the release PR from `preview` into `main`.
4. **The Release (02-publish-release.yml):**
    * When a maintainer merges the release PR into `main`, Google's `release-please` bot wakes up.
    * The bot creates a Git Tag (e.g., `1.1.0`) on `main`.
    * The bot publishes a Release (e.g., `1.1.0`) pointing to `main`.
5. **Sync (03-sync-release.yml):**
    * `main` automatically opens a PR back to `develop` to ensure the changelog and version number are synchronized across the board.
    * `preview` is fast-forwarded to `main`'s HEAD — but only after confirming `preview` is a strict ancestor of `main`. If `preview` has diverged, the workflow fails and requires manual resolution before the fast-forward can proceed.

### Hotfixes

Use this when a fix can't wait for the next release:

1. **Branch from `main`:** `git fetch && git switch -c hotfix/<name> origin/main`. Commit the fix as `fix: ...`.
2. **Open a PR into `main`.** Merge it when its checks have passed. GitHub doesn't enforce them on `main`, so look first.
3. **Merge the Release PR** that opens for it, such as `1.4.1`. This publishes the release.
4. **Let it sync.** The fix is merged into `preview`, the waiting Release PR is updated, and the usual PR into `develop` opens. If the fix conflicts with work in `preview`, a PR opens there for you to resolve.

* **Before the first hotfix,** the project needs one normal release, so that `06-hotfix.yml` is on `main`.
* **Leave database migrations out.** Their numbers can clash with migrations that are waiting in `preview`.
* **Don't merge the normal Release PR between steps 2 and 4.** It doesn't know about the hotfix yet.

---

## 5. Troubleshooting

**Q: `sync-release` failed with "'preview' is not a strict ancestor of 'main'".**

* `preview` contains commits that are not in `main` — it has either diverged or moved ahead of `main` outside of the normal release flow.
* Inspect the divergence: `git log origin/main..origin/preview` will list the extra commits on `preview`.
* Common causes: a direct push to `preview`, a manually merged PR that bypassed the release flow, or a reverted release commit.
* Resolve by either cherry-picking the extra commits into a proper feature PR, or (as an exceptional manual recovery path) resetting `preview` to `main` if the commits are no longer needed: `git push origin origin/main:refs/heads/preview --force-with-lease`.
* Once `preview` is back in line with `main`, do not use **Actions → sync-release → Run workflow** as a retry path. Instead, let `03-sync-release.yml` run again from the normal release flow on the next merged release PR into `main`, or trigger the equivalent sync steps manually if you need the branches aligned immediately.

**Q: The release PR isn't appearing.**

* Did you use Conventional Commits (e.g., `feat:`)?
* Check the Actions tab for `01-build-release.yml`.
* Ensure `.release-please-manifest.json` matches the version in `package.json`.
* Ensure the `name` in `package.json` is the same as the repository name. The workflow looks for a release branch named after the repository, and `release-please` names it after the package.

**Q: The release happened, but `main` wasn't tagged.**

* Check `02-publish-release.yml`.
* Ensure the `RELEASE_PLEASE_TOKEN` (or the bot user) has `contents: write` permissions.
* Ensure you merged the PR into `main` and not `preview`.

**Q: I merged a `feat`, but the version didn't bump.**

* Was the feature merged into `preview`?
* Wait. The bot sometimes takes 2-3 minutes to run the scan and open the PR.
