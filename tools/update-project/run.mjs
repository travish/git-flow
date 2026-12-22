// Opens a pull request that moves a project to another release of git-flow. Dependabot can't do
// this, because it can't read this private repository. Uses your GitHub CLI login.
//
// Usage: node tools/update-project/run.mjs --repo owner/name [--to 4.1.0] [--dry-run]
// Without --to, it uses the latest release. An older release rolls the project back.

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { hasSharedWorkflows } from "../../scripts/init-project.mjs";
import { gh, parseRepo, rest } from "../../scripts/lib/github.mjs";
import { git } from "../lib/git.mjs";
import { needsAttention, setVersion } from "./versions.mjs";

const TEMPLATE = "travish/git-flow";

function update({ repo, to, dryRun }) {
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

	const dir = mkdtempSync(join(tmpdir(), "update-project-"));
	try {
		gh(["repo", "clone", slug, dir, "--", "--quiet", "--depth", "1", "--branch", "preview"]);
		const workflows = join(dir, ".github/workflows");
		const from = new Set();
		const changed = [];
		for (const file of readdirSync(workflows)) {
			const before = readFileSync(join(workflows, file), "utf8");
			const after = setVersion(before, version);
			after.from.forEach((v) => from.add(v));
			if (after.text === before) continue;
			writeFileSync(join(workflows, file), after.text);
			changed.push(file);
		}
		if (from.size === 0) throw new Error(`${slug} doesn't call git-flow's shared workflows on 'preview'.`);
		if (changed.length === 0) return console.log(`${slug} already uses git-flow ${version}.`);

		const old = [...from].filter((v) => v !== version).join(", ");
		console.log(`${slug}: ${old} -> ${version} in ${changed.join(", ")}`);
		if (dryRun) return;

		const title = `ci: move git-flow to ${version}`;
		git(dir, "switch", "--quiet", "--create", branch);
		git(dir, "commit", "--quiet", "--all", "--message", title);
		git(dir, "push", "--quiet", "origin", branch);
		const notes = `https://github.com/${TEMPLATE}/releases/tag/${version}`;
		const warning = needsAttention(from, version)
			? "\n\n**This isn't an update within the same major version, so the project may need other changes too.** Check the release notes before you merge."
			: "";
		const body = `Moves the shared workflows from ${old} to ${version}. [Release notes](${notes})${warning}`;
		const pr = rest("POST", `repos/${slug}/pulls`, { title, head: branch, base: "preview", body });
		console.log(`Opened ${pr.html_url}`);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

try {
	const { values } = parseArgs({
		options: { repo: { type: "string" }, to: { type: "string" }, "dry-run": { type: "boolean", default: false } },
	});
	update({ repo: values.repo, to: values.to, dryRun: values["dry-run"] });
} catch (error) {
	console.error(`FAILED: ${error.message}`);
	process.exitCode = 1;
}
