// Finds unreleased commits that release-please would skip, and lists them again in a new commit on 'preview'.
//
// release-please reads the history of 'preview' from new to old, and stops at the last release. Commits that are older
// than that release but were merged after it come later in that order, so it never sees them. They would be missing from
// the changelog, and might not count for the version. The new commit changes no files. It holds their messages in
// blocks that release-please reads as separate commits.
//
// Usage: node .github/scripts/carry.mjs
// Needs GH_TOKEN, GITHUB_REPOSITORY and a checkout with the whole history and all tags.

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const BRANCH = "origin/preview";
const CARRIED = /^Carries: ([0-9a-f]{40})$/gm;
const TRAILERS = /^(co-authored-by|signed-off-by): .*\n?/gim;

/** True if release-please would list a commit with this message, or use it for the version. */
export function matters(message, visible) {
	const type = /^(\w+)(?:\([^)]*\))?(!)?: /.exec(message);
	return Boolean(type && (type[2] || visible.has(type[1].toLowerCase()))) || /^(BREAKING[ -]CHANGE|Release-As): /im.test(message);
}

/** The commit types that the changelog shows, from release-please's configuration. */
export function visibleTypes(config) {
	const sections = config.packages?.["."]?.["changelog-sections"] ?? config["changelog-sections"];
	return new Set(sections ? sections.filter((s) => !s.hidden).map((s) => s.type) : ["feat", "feature", "fix", "perf", "revert"]);
}

/**
 * Picks the commits to list again. `history` has every commit of the branch in the order release-please reads them, as
 * { sha, message }. `unreleased` has the ones that aren't in the last release, without merges. `release` is its commit.
 */
export function findSkipped({ history, unreleased, release, visible }) {
	const end = history.findIndex((c) => c.sha === release);
	if (end === -1) return [];
	const seen = history.slice(0, end);
	const known = new Set(seen.map((c) => c.sha));
	for (const { message } of seen) for (const [, sha] of message.matchAll(CARRIED)) known.add(sha);
	return unreleased.filter((c) => !known.has(c.sha) && !new RegExp(CARRIED.source, "m").test(c.message) && matters(c.message, visible));
}

/** The message of the commit that lists `commits` again. */
export function carryMessage(commits) {
	return [
		"chore: list unreleased changes again",
		"These commits are older than the last release, but were merged after it.\nrelease-please would skip them.",
		commits.map((c) => `Carries: ${c.sha}`).join("\n"),
		...commits.map((c) => `BEGIN_NESTED_COMMIT\n${c.message.replace(TRAILERS, "").trim()}\nEND_NESTED_COMMIT`),
	].join("\n\n");
}

/** Works out what to list again in the repository at `cwd`. Returns { reason } when there is nothing to do. */
export function plan(cwd) {
	const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
	const json = (file) => JSON.parse(git("show", `${BRANCH}:${file}`));
	const log = (...args) =>
		git("log", "--format=%H%n%B%x00", ...args)
			.split("\0")
			.map((entry) => entry.trim())
			.filter(Boolean)
			.map((entry) => ({ sha: entry.slice(0, 40), message: entry.slice(41) }));

	const version = json(".release-please-manifest.json")["."];
	const tag = [version, `v${version}`].find((name) => git("tag", "--list", name).trim());
	if (!tag) return { reason: `There is no tag for ${version} yet.` };
	const release = git("rev-list", "-n", "1", tag).trim();
	// The default order of 'git log' is the one GitHub's API uses.
	const history = log(BRANCH);
	if (!history.some((c) => c.sha === release)) return { reason: `'preview' doesn't contain ${tag}.` };

	const visible = visibleTypes(json("release-please-config.json"));
	const commits = findSkipped({ history, unreleased: log("--no-merges", `${tag}..${BRANCH}`), release, visible });
	if (commits.length === 0) return { reason: `No unreleased changes are older than ${tag}.` };
	return { commits, parent: history[0].sha, tree: git("rev-parse", `${BRANCH}^{tree}`).trim() };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const { reason, commits, parent, tree } = plan(process.cwd());
	if (reason) console.log(reason);
	else {
		const api = (method, path, body) =>
			JSON.parse(execFileSync("gh", ["api", "--method", method, `repos/${process.env.GITHUB_REPOSITORY}/${path}`, "--input", "-"], { encoding: "utf8", input: JSON.stringify(body) }));
		const { sha } = api("POST", "git/commits", { message: carryMessage(commits), tree, parents: [parent] });
		// Refused when 'preview' has moved on. The run for that newer push does the work then.
		api("PATCH", "git/refs/heads/preview", { sha, force: false });
		console.log(`Listed these again in ${sha}:`);
		for (const c of commits) console.log(`  ${c.sha.slice(0, 7)} ${c.message.split("\n")[0]}`);
	}
}
