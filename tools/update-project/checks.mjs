import { graphql, parseRepo } from "../../scripts/lib/github.mjs";

const QUERY = `query($owner: String!, $name: String!, $number: Int!) {
	repository(owner: $owner, name: $name) { pullRequest(number: $number) {
		state mergeStateStatus
		reviewThreads(first: 100) { nodes { isResolved } }
		commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
			__typename
			... on CheckRun { name status conclusion }
			... on StatusContext { context state }
		} } } } } }
	} }
}`;

/** Sums up a pull request, as GraphQL returns it, in { done, ready, text }. */
export function sumUp(pr) {
	if (pr.state !== "OPEN") return { done: true, ready: true, text: pr.state === "MERGED" ? "already merged" : "closed" };
	const all = (pr.commits.nodes[0].commit.statusCheckRollup?.contexts.nodes ?? []).map((c) =>
		c.__typename === "CheckRun"
			? { name: c.name, result: c.status === "COMPLETED" ? c.conclusion : "PENDING" }
			: { name: c.context, result: c.state === "EXPECTED" ? "PENDING" : c.state },
	);
	// Workflows cancel a run when a newer one starts, and GitHub lists both. Then only the other one counts.
	const checks = all.filter((c) => c.result !== "CANCELLED" || !all.some((other) => other.name === c.name && other.result !== "CANCELLED"));
	const names = (wanted) => checks.filter((c) => wanted(c.result)).map((c) => c.name);
	const pending = names((r) => r === "PENDING");
	const failed = names((r) => !["PENDING", "SUCCESS", "SKIPPED", "NEUTRAL"].includes(r));
	const threads = pr.reviewThreads.nodes.filter((t) => !t.isResolved).length;

	const problems = [];
	if (checks.length === 0) problems.push("no checks have started");
	if (pending.length > 0) problems.push(`still running: ${pending.join(", ")}`);
	if (failed.length > 0) problems.push(`failed: ${failed.join(", ")}`);
	if (threads > 0) problems.push(`${threads} open review thread${threads === 1 ? "" : "s"}`);
	if (pr.mergeStateStatus === "DIRTY") problems.push("has conflicts");
	// GitHub only works out whether a pull request can be merged after someone asks.
	const unknown = pr.mergeStateStatus === "UNKNOWN";
	const done = checks.length > 0 && pending.length === 0 && !unknown;
	// Such as a required check that never started.
	if (problems.length === 0 && pr.mergeStateStatus !== "CLEAN") problems.push(unknown ? "GitHub is still checking if it can be merged" : `GitHub says it can't be merged yet (${pr.mergeStateStatus.toLowerCase()})`);
	return { done, ready: problems.length === 0, text: problems.join("; ") || "ready to merge" };
}

/** Reads the state of a pull request from its address. */
export function readPull(url) {
	const [, slug, number] = /github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)$/.exec(url);
	return graphql(QUERY, { ...parseRepo(slug), number: Number(number) }).repository.pullRequest;
}

/**
 * Waits until the checks of all pull requests have finished, or `minutes` have passed. Returns their states by address.
 * A pull request must look finished twice in a row, because some checks only start after others.
 */
export async function waitForChecks(urls, { minutes, read = readPull, sleep, now = Date.now, log = console.log }) {
	const deadline = now() + minutes * 60_000;
	const states = new Map();
	const finished = new Map(urls.map((url) => [url, 0]));
	for (;;) {
		await sleep(20_000);
		for (const url of urls.filter((u) => finished.get(u) < 2)) {
			try {
				const state = sumUp(read(url));
				states.set(url, state);
				finished.set(url, state.done ? finished.get(url) + 1 : 0);
				if (finished.get(url) === 2) log(`Finished: ${url}`);
			} catch (error) {
				// Often only a short interruption, so it tries again until the time is up.
				states.set(url, { done: false, ready: false, text: `couldn't be read: ${error.message}` });
				finished.set(url, 0);
			}
		}
		if (urls.every((url) => finished.get(url) === 2) || now() >= deadline) return states;
	}
}
