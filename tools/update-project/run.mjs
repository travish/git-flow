// Opens a pull request that moves a project to another release of git-flow. Dependabot can't do
// this, because it can't read this private repository. Uses your GitHub CLI login.
//
// Usage: node tools/update-project/run.mjs --repo owner/name [--to 4.1.0] [--add <file>]... [--dry-run]
// Without --to, it uses the latest release. An older release rolls the project back.
// It lists git-flow workflows that the project doesn't have, and adds the ones named with --add.

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { hasSharedWorkflows } from "../../scripts/init-project.mjs";
import { gh, parseRepo, rest } from "../../scripts/lib/github.mjs";
import { git } from "../lib/git.mjs";
import { needsAttention, planUpdate } from "./plan.mjs";

const TEMPLATE = "travish/git-flow";
const WORKFLOWS = ".github/workflows";

/** Maps the name of each workflow file in a clone to its text. */
function readWorkflows(root) {
	const files = readdirSync(join(root, WORKFLOWS)).filter((file) => /\.ya?ml$/.test(file));
	return Object.fromEntries(files.map((file) => [file, readFileSync(join(root, WORKFLOWS, file), "utf8")]));
}

function update({ repo, to, add, dryRun }) {
	if (!repo) throw new Error("Pass the project with --repo owner/name.");
	const { owner, name } = parseRepo(repo);
	const slug = `${owner}/${name}`;
	const version = to ?? rest("GET", `repos/${TEMPLATE}/releases/latest`).tag_name;
	if (!/^\d+\.\d+\.\d+$/.test(version) || !hasSharedWorkflows(version))
		throw new Error(`'${version}' is not a git-flow release with shared workflows.`);

	// The time keeps the name unique, because the branch of an earlier update to this version may still exist.
	const prefix = `ci/git-flow-${version}-`;
	const branch = prefix + new Date().toISOString().replace(/\D/g, "").slice(0, 14);
	const open = rest("GET", `repos/${slug}/pulls?state=open&base=preview&per_page=100`).find((pr) => pr.head.ref.startsWith(prefix));
	if (open) return console.log(`Already open: ${open.html_url}`);

	const temp = mkdtempSync(join(tmpdir(), "update-project-"));
	try {
		const dir = join(temp, "project");
		gh(["repo", "clone", slug, dir, "--", "--quiet", "--depth", "1", "--branch", "preview"]);
		gh(["repo", "clone", TEMPLATE, join(temp, "template"), "--", "--quiet", "--depth", "1", "--branch", version]);
		const project = readWorkflows(dir);
		const plan = planUpdate({ project, template: readWorkflows(join(temp, "template")), version, add });
		if (plan.from.size === 0) throw new Error(`${slug} doesn't call git-flow's shared workflows on 'preview'.`);

		const old = [...plan.from].filter((v) => v !== version).join(", ");
		const added = Object.keys(plan.added);
		const lines = [];
		if (old) lines.push(`Moves the shared workflows from ${old} to ${version}.`);
		if (added.length > 0) lines.push(`Adds ${added.join(", ")}.`);
		if (plan.secrets.length > 0) lines.push(`The added workflows use these secrets: ${plan.secrets.join(", ")}.`);
		if (plan.removed.length > 0) lines.push(`Removes ${plan.removed.join(", ")}, because git-flow ${version} doesn't have what it calls.`);

		console.log(lines.length > 0 ? `${slug}:\n  ${lines.join("\n  ")}` : `${slug} already uses git-flow ${version}.`);
		if (plan.missing.length > 0) console.log(`  Not in the project: ${plan.missing.join(", ")}. Use --add <file> to add one.`);
		if (dryRun || lines.length === 0) return;

		for (const [file, text] of Object.entries({ ...plan.moved, ...plan.added })) writeFileSync(join(dir, WORKFLOWS, file), text);
		for (const file of plan.removed) rmSync(join(dir, WORKFLOWS, file));
		const title = old ? `ci: move git-flow to ${version}` : "ci: add git-flow workflows";
		git(dir, "switch", "--quiet", "--create", branch);
		git(dir, "add", "--all");
		git(dir, "commit", "--quiet", "--message", title);
		git(dir, "push", "--quiet", "origin", branch);
		if (needsAttention(plan.from, version))
			lines.push("**This isn't an update within the same major version, so the project may need other changes too.** Check the release notes before you merge.");
		lines.push(`[Release notes](https://github.com/${TEMPLATE}/releases/tag/${version})`);
		const pr = rest("POST", `repos/${slug}/pulls`, { title, head: branch, base: "preview", body: lines.join("\n\n") });
		console.log(`Opened ${pr.html_url}`);
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}

try {
	const { values } = parseArgs({
		options: {
			repo: { type: "string" },
			to: { type: "string" },
			add: { type: "string", multiple: true, default: [] },
			"dry-run": { type: "boolean", default: false },
		},
	});
	update({ repo: values.repo, to: values.to, add: values.add, dryRun: values["dry-run"] });
} catch (error) {
	console.error(`FAILED: ${error.message}`);
	process.exitCode = 1;
}
