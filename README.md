# git-flow

A template repository for new projects. It comes with an automated release pipeline, commit message checks, issue forms, and a standard set of labels.

- **Releases:** merge work into `preview`, and a release PR into `main` is written for you. See the [release guide](docs/git-flow.md).
- **Issues:** the same types, priorities, and labels in every project. See the [contributing guidelines](.github/CONTRIBUTING.md#issues).

## Start a project

You need [Node.js](https://nodejs.org/) 22.12 or later and the [GitHub CLI](https://cli.github.com/), signed in.

1. Create the repository. Use a lowercase name, because it is also the package name.

   ```bash
   gh repo create my-project --template travish/git-flow --private --clone
   cd my-project
   npm install
   ```

2. Turn the copied files into your project, then review and push them.

   ```bash
   node scripts/init-project.mjs --description "What it does"
   git add -A
   git commit -m "init: start project from template"
   git push
   ```

3. Add the [release token](docs/git-flow.md#release-token). Do this before the next step, which starts the first release workflow.

   ```bash
   gh secret set RELEASE_PLEASE_TOKEN
   ```

   Add the [review token](docs/git-flow.md#review-token) too, or delete `.github/workflows/claude-code-review.yml` if you don't want Claude to review pull requests.

   ```bash
   gh secret set CLAUDE_CODE_OAUTH_TOKEN
   ```

4. Apply the GitHub settings, which templates don't copy.

   ```bash
   node scripts/setup-repo.mjs
   ```

Then create a branch from `develop` and open your first pull request into `preview`.

## Working on the template

```bash
npm install
npm test
```

### Shared workflows

Projects don't copy the workflow logic. Their files call `.github/workflows/shared-*.yml` in this repository at a release, so:

- **A change reaches projects only through a release.** Use `feat:` or `fix:` for it, not `ci:`, which doesn't create one. Use `feat!:` if projects must change something, such as a check name, a secret or a permission.
- **This repository must stay available to them.** Under Settings → Actions → General → Access, it is accessible from repositories owned by the same user. Renaming or deleting it stops releases everywhere.
- **Released tags can't be moved or deleted.** A ruleset blocks it. Publish a new release instead.

To move every project to the latest release, open a pull request in each with:

```bash
node tools/update-project/run.mjs --all
```

It then waits for the checks, and lists which pull requests are ready to merge and what is wrong with the others. It never merges them. Add `--no-wait` to skip the wait. Running it again doesn't open a second pull request: it adds what is missing to the open one, and checks on it. The projects are listed in `tools/update-project/projects.json`; add new ones there. For a single project, use `--repo <owner>/<name>` instead of `--all`.

Add `--to <release>` for another version, or to roll back. If the project has a workflow that the older release doesn't, its file is removed.

A file that the project never changed is replaced by git-flow's new version. If a changed one needs a new secret, the pull request says so.

It also adds workflows that the project doesn't have, such as ones added in the new release. The pull request lists them and the secrets they use. Run `scripts/setup-repo.mjs` in case one needs a new label. Add `--skip <file>` for each one you don't want; this doesn't remove a workflow that is already there. Use `--dry-run` to look without opening a pull request.

To see how all projects are doing, run:

```bash
node tools/health/run.mjs
```

It shows each project's git-flow version, missing keys and tokens about to expire, changed settings, releases that need attention, and critical or high Dependabot alerts, with the command that fixes each one where there is one. It changes nothing. `FIX` means something is broken or urgent, `look` that it could become so, and `note` is only for information. Add `--repo <owner>/<name>` for a single project.

Before you switch a reviewer to another model, compare it with the ones in use:

```bash
node tools/reviewer-test/run.mjs --model claude --model ollama:glm-5.4 --model gemini:gemini-4-hydrogen
```

Each model reviews three small pull requests, twice: one with ten bugs and four traps that only look like bugs, one with seven subtler bugs, and one without bugs. The table shows what it found, how often it raised a false alarm, and what it used. It lists the findings that fit neither, for you to judge. Without `--model`, it tests the models in use. The reviews run in GitHub Actions with this repository's keys, and count towards your plans and API bills. The default two rounds cost about $1 for Gemini 4 Hydrogen. The bugs are described in `tools/reviewer-test/cases.mjs`, and a test proves that each one is real.

Rehearse a whole release in the private `git-flow-sandbox` repository before you release a change. Commit and push it first:

```bash
node tools/rehearsal/run.mjs
```

It makes the sandbox call the shared workflows at your commit, or at `--ref <release or commit>`, then opens and merges pull requests there until a new version is published and every branch is in sync. It then does the same for a hotfix while a feature is waiting in `preview`. It stops at the first thing that goes wrong. The sandbox needs its own `RELEASE_PLEASE_TOKEN` secret.

`tools/reviewer-avatars/` has logos for the [reviewers' GitHub Apps](docs/git-flow.md#reviewer-names-optional).

`tools/` stays in this repository and is removed from new projects. `tools/issue-standard/migrate.mjs` applies the issue standard to all repositories you own; the comment at the top lists its commands.
