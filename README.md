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

Before you release a change to the workflows, rehearse a whole release with them in the private `git-flow-sandbox` repository:

```bash
node tools/rehearsal/run.mjs
```

It copies the workflows from your checkout to the sandbox, then opens and merges pull requests there until a new version is published and every branch is in sync. It stops at the first thing that goes wrong. The sandbox needs its own `RELEASE_PLEASE_TOKEN` secret.

`tools/` stays in this repository and is removed from new projects. `tools/issue-standard/migrate.mjs` applies the issue standard to all repositories you own; the comment at the top lists its commands.
