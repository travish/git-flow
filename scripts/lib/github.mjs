// Small wrapper around the GitHub CLI, so the scripts never handle a token themselves.

import { spawnSync } from "node:child_process";

export class GitHubError extends Error {
	constructor(message, status) {
		super(message);
		this.status = status;
	}
}

/** Runs `gh` with the arguments given and returns its output. Throws GitHubError on failure. */
export function gh(args, input) {
	const result = spawnSync("gh", args, { encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 });
	if (result.error) throw new GitHubError(`Could not run the GitHub CLI (gh): ${result.error.message}`);
	if (result.status !== 0) {
		const status = /HTTP (\d{3})/.exec(result.stderr)?.[1];
		throw new GitHubError(`${result.stderr.trim()} [${result.stdout.trim().slice(0, 400)}]`, Number(status) || undefined);
	}
	return result.stdout;
}

/** Calls the REST API. `body` is sent as JSON. */
export function rest(method, path, body) {
	const args = ["api", "--method", method, "-H", "X-GitHub-Api-Version: 2026-03-10", path];
	if (body !== undefined) args.push("--input", "-");
	const out = gh(args, body === undefined ? undefined : JSON.stringify(body));
	return out.trim() ? JSON.parse(out) : null;
}

/** Reads every page of a REST list. */
export function restAll(path) {
	const out = gh(["api", "--paginate", "--slurp", "-H", "X-GitHub-Api-Version: 2026-03-10", path]);
	return JSON.parse(out).flat();
}

/** Calls the GraphQL API and returns `data`. */
export function graphql(query, variables = {}) {
	const out = JSON.parse(gh(["api", "graphql", "--input", "-"], JSON.stringify({ query, variables })));
	if (out.errors?.length) throw new GitHubError(out.errors.map((e) => e.message).join("; "));
	return out.data;
}

/** Turns a GitHub remote URL into { owner, name }, or null. */
export function parseRemote(url) {
	const m = /github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?\s*$/.exec(url);
	return m ? { owner: m[1], name: m[2] } : null;
}

/** Finds the GitHub repository of the current folder from its `origin` remote. */
export function currentRepo() {
	const result = spawnSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" });
	const repo = result.status === 0 ? parseRemote(result.stdout) : null;
	if (!repo) throw new Error("No GitHub 'origin' remote found. Run this inside a clone, or pass --repo owner/name.");
	return repo;
}

/** Parses "owner/name". */
export function parseRepo(text) {
	const m = /^([\w.-]+)\/([\w.-]+)$/.exec(text ?? "");
	if (!m) throw new Error(`Expected owner/name, got '${text}'.`);
	return { owner: m[1], name: m[2] };
}
