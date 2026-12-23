// Opens a pull request that moves a project to another release of git-flow, or one in each project. Dependabot
// can't do this, because it can't read this private repository. Uses your GitHub CLI login.
//
// Usage: node tools/update-project/run.mjs --repo owner/name [--to 4.1.0] [--skip <file>]... [--dry-run]
//        node tools/update-project/run.mjs --all [--no-wait] [the same options]
// With --all, it updates the projects in projects.json, waits for their checks and sums up the result.
// Without --to, it uses the latest release. An older release rolls the project back.
// It also adds git-flow workflows that the project doesn't have, except the ones named with --skip.
// If a pull request for the same release is still open, it adds what is missing there.

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { hasSharedWorkflows } from "../../scripts/init-project.mjs";
import { gh, parseRepo, rest } from "../../scripts/lib/github.mjs";
import { git } from "../lib/git.mjs";
import { waitForChecks } from "./checks.mjs";
import { needsAttention, planUpdate, setVersion } from "./plan.mjs";

const TEMPLATE = "travish/git-flow";
const WORKFLOWS = ".github/workflows";
const PROJECTS = fileURLToPath(new URL("projects.json", import.meta.url));
const WAIT_MINUTES = 20;

/** Maps the name of each workflow file in a clone to its text. */
function readWorkflows(root) {
	const files = readdirSync(join(root, WORKFLOWS)).filter((file) => /\.ya?ml$/.test(file));
	return Object.fromEntries(files.map((file) => [file, readFileSync(join(root, WORKFLOWS, file), "utf8")]));
}

const templates = new Map();

/** The workflows of git-flow at `version`. */
function readTemplate(version) {
	if (!templates.has(version)) {
		const temp = mkdtempSync(join(tmpdir(), "update-project-"));
		try {
			const dir = join(temp, "template");
			gh(["repo", "clone", TEMPLATE, dir, "--", "--quiet", "--depth", "1", "--branch", version]);
			templates.set(version, readWorkflows(dir));
		} finally {
			rmSync(temp, { recursive: true, force: true });
		}
	}
	return templates.get(version);
}

/** Like readTemplate, for the versions a project uses now. One that isn't a release, such as a commit, is left out. */
function readPrevious(project) {
	const versions = new Set(Object.values(project).flatMap((text) => [...setVersion(text, "").from]));
	return Object.fromEntries([...versions].filter((v) => /^\d+\.\d+\.\d+$/.test(v)).map((v) => [v, readTemplate(v)]));
}

/** Opens the update for one project, or completes the open one. Returns the address of its pull request, or null when there is none. */
function update({ slug, version, template, skip, dryRun }) {
	// The time keeps the name unique, because the branch of an earlier update to this version may still exist.
	const prefix = `ci/git-flow-${version}-`;
	const updates = rest("GET", `repos/${slug}/pulls?state=open&base=preview&per_page=100`).filter((pr) => pr.head.ref.startsWith("ci/git-flow-"));
	const open = updates.find((pr) => pr.head.ref.startsWith(prefix));
	const branch = open?.head.ref ?? prefix + new Date().toISOString().replace(/\D/g, "").slice(0, 14);

	const temp = mkdtempSync(join(tmpdir(), "update-project-"));
	try {
		const dir = join(temp, "project");
		gh(["repo", "clone", slug, dir, "--", "--quiet", "--depth", "1", "--branch", open ? branch : "preview"]);
		const project = readWorkflows(dir);
		const plan = planUpdate({ project, template, version, previous: readPrevious(project), skip });
		if (plan.from.size === 0) throw new Error(`${slug} doesn't call git-flow's shared workflows on '${open ? branch : "preview"}'.`);

		const old = [...plan.from].filter((v) => v !== version).join(", ");
		const added = Object.keys(plan.added);
		const lines = [];
		if (old) lines.push(`Moves the shared workflows from ${old} to ${version}.`);
		if (added.length > 0) lines.push(`Adds ${added.join(", ")}.`);
		const refreshed = Object.keys(plan.refreshed);
		if (refreshed.length > 0) lines.push(`Updates ${refreshed.join(", ")} to git-flow's new version of the file.`);
		if (plan.secrets.length > 0) lines.push(`The new files use these secrets: ${plan.secrets.join(", ")}.`);
		if (plan.removed.length > 0) lines.push(`Removes ${plan.removed.join(", ")}, because git-flow ${version} doesn't have what it calls.`);
		if (plan.byHand.length > 0 && lines.length > 0) lines.push(`These files have changes of your own, so add their new secrets by hand: ${plan.byHand.join("; ")}.`);

		const complete = open ? `${slug}: already open and complete: ${open.html_url}` : `${slug} already uses git-flow ${version}.`;
		console.log(lines.length > 0 ? `${slug}:\n  ${lines.join("\n  ")}` : complete);
		if (plan.notAdded.length > 0) console.log(`  Not added: ${plan.notAdded.join(", ")}. Either you skipped it, or the project has another file with that name.`);
		if (added.length > 0) console.log(`  An added workflow may need a new label: node scripts/setup-repo.mjs --repo ${slug}`);
		for (const pr of updates.filter((u) => u !== open)) console.log(`  An update to another version is still open: ${pr.html_url}`);
		if (dryRun || lines.length === 0) return open?.html_url ?? null;

		for (const [file, text] of Object.entries({ ...plan.moved, ...plan.refreshed, ...plan.added })) writeFileSync(join(dir, WORKFLOWS, file), text);
		for (const file of plan.removed) rmSync(join(dir, WORKFLOWS, file));
		const title = old ? `ci: move git-flow to ${version}` : "ci: add git-flow workflows";
		if (!open) git(dir, "switch", "--quiet", "--create", branch);
		git(dir, "add", "--all");
		git(dir, "commit", "--quiet", "--message", title);
		git(dir, "push", "--quiet", "origin", branch);
		if (open) {
			rest("PATCH", `repos/${slug}/pulls/${open.number}`, { body: [...lines, open.body].filter(Boolean).join("\n\n") });
			console.log(`  Added to the open pull request: ${open.html_url}`);
			return open.html_url;
		}
		if (needsAttention(plan.from, version))
			lines.push("**This isn't an update within the same major version, so the project may need other changes too.** Check the release notes before you merge.");
		lines.push(`[Release notes](https://github.com/${TEMPLATE}/releases/tag/${version})`);
		const pr = rest("POST", `repos/${slug}/pulls`, { title, head: branch, base: "preview", body: lines.join("\n\n") });
		console.log(`  Opened ${pr.html_url}`);
		return pr.html_url;
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}

async function main({ repo, all, to, skip, "dry-run": dryRun, "no-wait": noWait }) {
	if (all === Boolean(repo)) throw new Error("Pass one project with --repo owner/name, or all of them with --all.");
	const slugs = (all ? JSON.parse(readFileSync(PROJECTS, "utf8")) : [repo]).map((slug) => {
		const { owner, name } = parseRepo(slug);
		return `${owner}/${name}`;
	});
	const version = to ?? rest("GET", `repos/${TEMPLATE}/releases/latest`).tag_name;
	if (!/^\d+\.\d+\.\d+$/.test(version) || !hasSharedWorkflows(version))
		throw new Error(`'${version}' is not a git-flow release with shared workflows.`);

	const template = readTemplate(version);

	const results = [];
	for (const slug of slugs) {
		try {
			results.push({ slug, url: update({ slug, version, template, skip, dryRun }) });
		} catch (error) {
			// The other projects can still be updated.
			console.error(`FAILED: ${slug}: ${error.message}`);
			process.exitCode = 1;
			results.push({ slug, failed: true });
		}
	}
	if (!all || dryRun) return;

	const urls = results.filter((r) => r.url).map((r) => r.url);
	let states = new Map();
	if (urls.length > 0 && !noWait) {
		console.log(`\nWaiting for the checks, for up to ${WAIT_MINUTES} minutes. Stopping this doesn't affect the pull requests.`);
		states = await waitForChecks(urls, { minutes: WAIT_MINUTES, sleep });
	}
	console.log("\nSummary");
	for (const { slug, url, failed } of results) {
		const state = states.get(url);
		if (state && !state.ready) process.exitCode = 1;
		console.log(`  ${slug}: ${failed ? "FAILED, see above" : !url ? "nothing to change" : `${state?.text ?? "open"}, ${url}`}`);
	}
}

try {
	const { values } = parseArgs({
		options: {
			repo: { type: "string" },
			all: { type: "boolean", default: false },
			to: { type: "string" },
			skip: { type: "string", multiple: true, default: [] },
			"dry-run": { type: "boolean", default: false },
			"no-wait": { type: "boolean", default: false },
		},
	});
	await main(values);
} catch (error) {
	console.error(`FAILED: ${error.message}`);
	process.exitCode = 1;
}
