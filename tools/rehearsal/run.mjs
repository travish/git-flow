// Rehearses a whole release in a sandbox repository, using the workflows of a pushed commit:
// feature PR -> preview -> release PR -> main -> tag and release -> sync PR -> develop.
// Then a hotfix is released past a feature that waits in preview, and the feature after it.
//
// It pushes branches, merges pull requests and publishes a release there, so it only accepts
// repositories whose name ends in '-sandbox'.
//
// The sandbox calls the shared workflows at that commit, so commit and push before you run this.
//
// Usage: node tools/rehearsal/run.mjs [--ref <release or commit>] [--repo owner/name-sandbox]

import { appendFileSync, cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gh, parseRepo, rest } from "../../scripts/lib/github.mjs";
import { hasSharedWorkflows, pinWorkflows } from "../../scripts/init-project.mjs";
import { git } from "../lib/git.mjs";
import { assertSandbox, nextMinor, nextPatch, noteProblems } from "./checks.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const UNDER_TEST = [".github/workflows", "commitlint.config.mjs", "release-please-config.json"];
const MINUTE = 60_000;

const { values } = parseArgs({
	options: { ref: { type: "string" }, repo: { type: "string", default: "travish/git-flow-sandbox" } },
});
const repo = parseRepo(values.repo);
const slug = `${repo.owner}/${repo.name}`;
const api = `repos/${slug}`;
const releaseBranch = `release-please--branches--preview--components--${repo.name}`;
const id = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
const summary = `rehearse release ${id}`;
const older = `rehearse an older change ${id}`;
const started = Date.now();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (text) => console.log(`${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s  ${text}`);

function check(ok, problem) {
	if (!ok) throw new Error(problem);
}

/** Calls `read` until it returns something, or fails after `limit`. */
async function waitFor(what, read, limit = 5 * MINUTE) {
	const end = Date.now() + limit;
	for (;;) {
		const result = read();
		if (result) return result;
		check(Date.now() < end, `Timed out waiting for ${what}.`);
		await sleep(5000);
	}
}

/** The commit of this checkout. Uncommitted workflow changes would be left out, so they are refused. */
function headCommit() {
	check(!git(ROOT, "status", "--porcelain", "--", ...UNDER_TEST, ".github/scripts"), "Commit your workflow changes first.");
	return git(ROOT, "rev-parse", "HEAD");
}

const sha = (branch) => rest("GET", `${api}/git/ref/heads/${branch}`).object.sha;
const branchExists = (branch) => rest("GET", `${api}/git/matching-refs/heads/${branch}`).some((r) => r.ref === `refs/heads/${branch}`);
const file = (path, ref) => Buffer.from(rest("GET", `${api}/contents/${path}?ref=${ref}`).content, "base64").toString("utf8");
const openPr = (head, base) => rest("GET", `${api}/pulls?state=open&head=${repo.owner}:${head}&base=${base}`)[0];

/** Waits for a workflow run on a commit, and fails if the run did. With `since`, ignores runs from before that time. */
async function workflow(name, event, headSha, since = "") {
	const run = await waitFor(`'${name}' to finish`, () => {
		const { workflow_runs: runs } = rest("GET", `${api}/actions/runs?head_sha=${headSha}&event=${event}&per_page=100`);
		return runs.find((r) => r.name === name && r.status === "completed" && r.created_at >= since);
	});
	check(run.conclusion === "success", `'${name}' ended as '${run.conclusion}': ${run.html_url}`);
	log(`${name} passed`);
}

/** Waits until GitHub would let a person merge the pull request, then merges it. */
async function merge(number) {
	await waitFor(`PR #${number} to be mergeable`, () => {
		const { mergeable_state: state } = rest("GET", `${api}/pulls/${number}`);
		check(state !== "dirty", `PR #${number} has conflicts.`);
		return state === "clean" || state === "unstable";
	});
	const { head } = rest("GET", `${api}/pulls/${number}`);
	const merged = rest("PUT", `${api}/pulls/${number}/merge`, { merge_method: "merge", sha: head.sha });
	log(`merged #${number}`);
	return { headSha: head.sha, mergeSha: merged.sha };
}

/** Clones a branch of the sandbox, lets `change` commit to a new one, and opens a pull request back. */
function propose({ from, branch, title, change }) {
	const dir = mkdtempSync(join(tmpdir(), "rehearsal-"));
	try {
		gh(["repo", "clone", slug, dir, "--", "--quiet", "--branch", from]);
		git(dir, "switch", "--quiet", "--create", branch);
		change(dir);
		git(dir, "push", "--quiet", "origin", branch);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
	const pr = rest("POST", `${api}/pulls`, { title, head: branch, base: from, body: "" });
	log(`opened #${pr.number}`);
	return pr;
}

function commitLine(dir, file, message) {
	appendFileSync(join(dir, file), `- ${id}\n`);
	git(dir, "add", "--all");
	git(dir, "commit", "--quiet", "--message", message);
}

/** Checks an open release PR: its version, that its notes list `changes` once each and `others` not at all, and its last commit. Returns the message of that commit. */
async function checkRelease(release, head, version, changes, others = []) {
	check(release, "No release PR into 'main' was opened.");
	check(release.title.endsWith(` ${version}`), `Expected a release PR for ${version}, got '${release.title}'.`);
	const changelog = file("CHANGELOG.md", head);
	for (const [where, notes] of [["release PR", release.body], ["CHANGELOG.md", changelog]])
		for (const change of changes) check(noteProblems(notes, change).length === 0, `${where}: ${noteProblems(notes, change)}`);
	for (const other of others) check(!release.body.includes(other), `The release PR lists '${other}', which isn't part of it.`);
	const { head: { sha: last } } = rest("GET", `${api}/pulls/${release.number}`);
	const commit = rest("GET", `${api}/commits/${last}`);
	check(commit.author?.type === "User", `The last commit of the release PR is by '${commit.commit.author.name}', not by the owner of the token.`);
	const runs = await waitFor("the checks of the release PR to start", () => {
		const found = rest("GET", `${api}/actions/runs?head_sha=${last}`).workflow_runs;
		return found.some((run) => run.name === "ci") && found;
	});
	const held = runs.filter((run) => run.conclusion === "action_required").map((run) => run.name);
	check(held.length === 0, `GitHub holds back checks of the release PR: ${held.join(", ")}`);
	log(`release PR #${release.number} is correct`);
	return commit.commit.message;
}

/** Merges a release PR and checks that it was published. */
async function publish(release, version, changes) {
	const { headSha } = await merge(release.number);
	await Promise.all([workflow("publish-release", "pull_request", headSha), workflow("sync-release", "pull_request", headSha)]);
	const published = rest("GET", `${api}/releases/tags/${version}`);
	check(!published.draft, `Release ${version} is still a draft.`);
	for (const change of changes) check(noteProblems(published.body, change).length === 0, `Release notes: ${noteProblems(published.body, change)}`);
	check(JSON.parse(file("package.json", "main")).version === version, `package.json on 'main' is not at ${version}.`);
	log(`published ${version}`);
}

/** Checks that all branches agree after a normal release, and merges the sync PR. */
async function finish() {
	check(sha("preview") === sha("main"), "'preview' was not fast-forwarded to 'main'.");
	const extra = openPr(releaseBranch, "main") ?? openPr(releaseBranch, "preview");
	check(!extra, `Another release PR was opened after the release: #${extra?.number}`);
	const sync = openPr("main", "develop");
	check(sync, "No sync PR into 'develop' was opened.");
	await merge(sync.number);
	const behind = rest("GET", `${api}/compare/develop...main`).ahead_by;
	check(behind === 0, `'develop' is missing ${behind} commits from 'main'.`);
}

const versionOn = (branch) => JSON.parse(file("package.json", branch)).version;

/** feature PR -> preview -> release PR -> main -> tag and release -> sync PR -> develop. */
async function rehearseRelease(ref, hotfixes) {
	const version = nextMinor(versionOn("main"));
	log(`rehearsing ${version} in ${slug} with git-flow ${ref}`);
	const branch = `feat/rehearsal-${id}`;
	const feature = propose({
		from: "preview",
		branch,
		title: `feat: ${summary}`,
		change(dir) {
			for (const path of UNDER_TEST) {
				rmSync(join(dir, path), { recursive: true, force: true });
				cpSync(join(ROOT, path), join(dir, path), { recursive: true });
			}
			if (!hotfixes) rmSync(join(dir, ".github/workflows/06-hotfix.yml"), { force: true });
			pinWorkflows(dir, ref);
			// Older than the last release, as on a branch that was started before it. release-please skips such commits.
			process.env.GIT_COMMITTER_DATE = "2020-01-01T00:00:00Z";
			git(dir, "commit", "--quiet", "--allow-empty", "--message", `fix: ${older}`);
			delete process.env.GIT_COMMITTER_DATE;
			commitLine(dir, "rehearsals.md", `feat: ${summary}`);
		},
	});
	const { headSha, mergeSha } = await merge(feature.number);
	await Promise.all([workflow("build-release", "push", mergeSha), workflow("delete-merged-branch", "pull_request", headSha)]);
	check(!branchExists(branch), `'${branch}' was not deleted after its merge.`);

	const release = openPr(releaseBranch, "main");
	const last = await checkRelease(release, releaseBranch, version, [summary, older]);
	// The merge commit of the feature repeats its title, so there is always something to remove here.
	check(last.startsWith("chore: remove duplicate changelog entries"), `The last commit of the release PR is '${last}'.`);
	await publish(release, version, [summary, older]);
	await finish();
}

/** hotfix PR -> main -> release PR -> tag and release, while a feature waits in preview. Then releases the feature. */
async function rehearseHotfix() {
	const waiting = `rehearse a waiting feature ${id}`;
	const urgent = `rehearse a hotfix ${id}`;
	const [patch, minor] = [nextPatch(versionOn("main")), nextMinor(versionOn("main"))];
	log(`rehearsing hotfix ${patch}, with a feature for ${minor} waiting`);

	// 1. The feature waits in 'preview', with its release PR open.
	const feature = propose({ from: "preview", branch: `feat/waiting-${id}`, title: `feat: ${waiting}`, change: (dir) => commitLine(dir, "rehearsals.md", `feat: ${waiting}`) });
	await workflow("build-release", "push", (await merge(feature.number)).mergeSha);
	await checkRelease(openPr(releaseBranch, "main"), releaseBranch, minor, [waiting]);
	const before = sha("preview");

	// 2. A branch from 'preview' is refused, because it would release the feature.
	const jobResult = (headSha) =>
		waitFor("the hotfix check to finish", () => rest("GET", `${api}/commits/${headSha}/check-runs?per_page=100`).check_runs.find((r) => r.name === "hotfix / check" && r.status === "completed"));
	const hotfix = propose({ from: "main", branch: `hotfix/rehearsal-${id}`, title: `fix: ${urgent}`, change: (dir) => commitLine(dir, "hotfixes.md", `fix: ${urgent}`) });
	const wrongDir = mkdtempSync(join(tmpdir(), "rehearsal-"));
	let wrong;
	try {
		gh(["repo", "clone", slug, wrongDir, "--", "--quiet", "--branch", "preview"]);
		git(wrongDir, "switch", "--quiet", "--create", `hotfix/wrong-${id}`);
		commitLine(wrongDir, "hotfixes.md", "fix: started from the wrong branch");
		git(wrongDir, "push", "--quiet", "origin", `hotfix/wrong-${id}`);
		wrong = rest("POST", `${api}/pulls`, { title: "fix: started from the wrong branch", head: `hotfix/wrong-${id}`, base: "main", body: "" });
	} finally {
		rmSync(wrongDir, { recursive: true, force: true });
	}
	const [right, refused] = await Promise.all([jobResult(hotfix.head.sha), jobResult(wrong.head.sha)]);
	rest("PATCH", `${api}/pulls/${wrong.number}`, { state: "closed" });
	rest("DELETE", `${api}/git/refs/heads/hotfix/wrong-${id}`);
	check(right.conclusion === "success", `The hotfix check ended as '${right.conclusion}': ${right.html_url}`);
	check(refused.conclusion === "failure", "A hotfix that was started from 'preview' was not refused.");
	log("the hotfix check works");

	// 3. The hotfix gets its own release PR, without the feature.
	const { headSha } = await merge(hotfix.number);
	const { merged_at: mergedAt } = rest("GET", `${api}/pulls/${hotfix.number}`);
	await workflow("hotfix", "pull_request", headSha, mergedAt);
	const hotfixBranch = `release-please--branches--main--components--${repo.name}`;
	const release = openPr(hotfixBranch, "main");
	await checkRelease(release, hotfixBranch, patch, [urgent], [waiting]);
	check(sha("preview") === before, "'preview' changed before the hotfix was released.");
	await publish(release, patch, [urgent]);
	check(rest("GET", `${api}/compare/preview...main`).ahead_by === 0, "The hotfix was not merged into 'preview'.");
	// The next build may have added a commit on top of it already.
	const synced = rest("GET", `${api}/commits?sha=preview&per_page=10`).find((c) => c.commit.message.startsWith(`chore: sync hotfix ${patch} `));
	check(synced?.author?.type === "User", `The commit that merged the hotfix into 'preview' is ${synced ? `by '${synced.commit.author.name}', not by a user` : "missing"}.`);

	// 4. The waiting release PR now builds on the hotfix, and still lists the feature.
	await waitFor("the waiting release PR to include the hotfix", () => {
		const { total_count: busy } = rest("GET", `${api}/actions/workflows/01-build-release.yml/runs?branch=preview&status=in_progress`);
		const { total_count: queued } = rest("GET", `${api}/actions/workflows/01-build-release.yml/runs?branch=preview&status=queued`);
		return busy + queued === 0 && openPr(releaseBranch, "main") && file("CHANGELOG.md", releaseBranch).includes(urgent);
	});
	const next = openPr(releaseBranch, "main");
	await checkRelease(next, releaseBranch, minor, [waiting], [urgent, summary]);
	await publish(next, minor, [waiting]);
	await finish();
}

async function rehearse() {
	assertSandbox(repo);
	try {
		rest("GET", `${api}/actions/secrets/RELEASE_PLEASE_TOKEN`);
	} catch (error) {
		if (error.status !== 404) throw error;
		throw new Error(`RELEASE_PLEASE_TOKEN is missing. Run: gh secret set RELEASE_PLEASE_TOKEN --repo ${slug}`);
	}
	const ref = values.ref ?? headCommit();
	check(hasSharedWorkflows(ref), `'${ref}' isn't on GitHub, or has no shared workflows. Push it first.`);
	const hotfixes = hasSharedWorkflows(ref, "shared-hotfix.yml");
	const leftover = rest("GET", `${api}/pulls?state=open`).map((pr) => `#${pr.number}`);
	check(leftover.length === 0, `Merge or close the open pull requests in ${slug} first: ${leftover.join(", ")}`);

	await rehearseRelease(ref, hotfixes);
	log("The whole release worked.");
	if (!hotfixes) return log("This version of git-flow has no hotfixes to rehearse.");
	await rehearseHotfix();
	log("The hotfix worked.");
}

try {
	await rehearse();
} catch (error) {
	console.error(`\nFAILED: ${error.message}`);
	process.exitCode = 1;
}
