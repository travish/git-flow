// Applies the GitHub settings that a template repository does not copy: branches, merge
// settings, workflow permissions, branch rulesets, and labels. Safe to run again.
//
// Usage: node scripts/setup-repo.mjs [--dry-run] [--repo owner/name]

import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { currentRepo, parseRepo, rest, restAll } from "./lib/github.mjs";
import { planLabels, readLabels } from "./lib/labels.mjs";
import { planRulesets, readRulesets } from "./lib/rulesets.mjs";

const LABELS_FILE = fileURLToPath(new URL("../.github/labels.json", import.meta.url));
const RULESETS_FILE = fileURLToPath(new URL("../.github/rulesets.json", import.meta.url));

const SETTINGS = {
	allow_merge_commit: true,
	allow_squash_merge: false,
	allow_rebase_merge: false,
	// Keeps the changelog, which is the release PR's body, in the merge commit.
	merge_commit_title: "PR_TITLE",
	merge_commit_message: "PR_BODY",
	// `preview` is the head branch of some PRs into `main`, so GitHub must not delete it.
	delete_branch_on_merge: false,
	// Only people merge. The reviewers can approve, and nothing may act on that.
	allow_auto_merge: false,
};

const { values } = parseArgs({ options: { "dry-run": { type: "boolean", default: false }, repo: { type: "string" } } });
const dryRun = values["dry-run"];
const { owner, name } = values.repo ? parseRepo(values.repo) : currentRepo();
const api = `repos/${owner}/${name}`;
let changes = 0;
let failures = 0;

function change(description, run) {
	changes++;
	if (dryRun) return console.log(`would ${description}`);
	try {
		run();
		console.log(`done: ${description}`);
	} catch (error) {
		failures++;
		console.error(`FAILED: ${description}\n  ${error.message}`);
	}
}

/** Runs a read that may answer "not found", and returns null in that case. */
function orNull(read) {
	try {
		return read();
	} catch (error) {
		if (error.status === 404) return null;
		throw error;
	}
}

console.log(`${owner}/${name}${dryRun ? " (dry run)" : ""}`);

// Branches
const branches = new Set(restAll(`${api}/branches?per_page=100`).map((b) => b.name));
if (!branches.has("main")) {
	console.error("This repository has no 'main' branch yet. Push it first.");
	process.exit(1);
}
const mainSha = rest("GET", `${api}/git/ref/heads/main`).object.sha;
for (const branch of ["develop", "preview"]) {
	if (!branches.has(branch))
		change(`create branch '${branch}' from 'main'`, () =>
			rest("POST", `${api}/git/refs`, { ref: `refs/heads/${branch}`, sha: mainSha }),
		);
}

// Merge settings
const repo = rest("GET", api);
const settings = Object.fromEntries(Object.entries(SETTINGS).filter(([key, value]) => repo[key] !== value));
if (Object.keys(settings).length > 0)
	change(`change settings: ${Object.keys(settings).join(", ")}`, () => rest("PATCH", api, settings));

// Workflow permissions. The workflows ask for the write access they need themselves.
const permissions = rest("GET", `${api}/actions/permissions/workflow`);
if (!permissions.can_approve_pull_request_reviews)
	change("allow GitHub Actions to create and approve pull requests", () =>
		rest("PUT", `${api}/actions/permissions/workflow`, { ...permissions, can_approve_pull_request_reviews: true }),
	);

// Branch rules. Rulesets with other names are left as they are.
const currentRulesets = restAll(`${api}/rulesets?includes_parents=false&per_page=100`).map(({ id }) =>
	rest("GET", `${api}/rulesets/${id}`),
);
const rulesets = planRulesets(currentRulesets, readRulesets(RULESETS_FILE));
for (const ruleset of rulesets.create)
	change(`create ruleset '${ruleset.name}'`, () => rest("POST", `${api}/rulesets`, ruleset));
for (const { id, to } of rulesets.update)
	change(`update ruleset '${to.name}'`, () => rest("PUT", `${api}/rulesets/${id}`, to));

// Labels
const { wanted, removeWhenUnused } = readLabels(LABELS_FILE);
const existing = restAll(`${api}/labels?per_page=100`);
const labels = planLabels(existing, wanted);
for (const label of labels.create) change(`create label '${label.name}'`, () => rest("POST", `${api}/labels`, label));
for (const { from, to } of labels.update)
	change(`update label '${from}'`, () =>
		rest("PATCH", `${api}/labels/${encodeURIComponent(from)}`, {
			new_name: to.name,
			color: to.color,
			description: to.description,
		}),
	);
for (const label of existing.filter((e) => removeWhenUnused.includes(e.name))) {
	const users = rest("GET", `${api}/issues?state=all&per_page=1&labels=${encodeURIComponent(label.name)}`);
	if (users.length > 0) console.log(`kept label '${label.name}': issues or pull requests still use it`);
	else change(`delete unused label '${label.name}'`, () => rest("DELETE", `${api}/labels/${encodeURIComponent(label.name)}`));
}

// The release and review tokens. Only their names can be read, never their values.
for (const token of ["RELEASE_PLEASE_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"]) {
	const secret = orNull(() => rest("GET", `${api}/actions/secrets/${token}`));
	if (!secret) console.log(`\nStill needed: gh secret set ${token} --repo ${owner}/${name}`);
}

if (changes === 0) console.log("Nothing to change.");
if (failures > 0) process.exit(1);
