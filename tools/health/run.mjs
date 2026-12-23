// Reports the health of every project that uses git-flow, and of git-flow itself. Changes nothing, and reads only the
// names and dates of secrets. Uses your GitHub CLI login.
//
// Usage: node tools/health/run.mjs [--repo owner/name]...
// Exits with 1 if something needs fixing.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { graphql, parseRepo, rest, restAll } from "../../scripts/lib/github.mjs";
import { readLabels } from "../../scripts/lib/labels.mjs";
import { readRulesets } from "../../scripts/lib/rulesets.mjs";
import { format, judge } from "./judge.mjs";

const TEMPLATE = "travish/git-flow";
const file = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

const TREE = "{ ... on Tree { entries { name object { ... on Blob { text } } } } }";
const QUERY = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
	preview: object(expression: "preview:.github/workflows") ${TREE}
	main: object(expression: "main:.github/workflows") ${TREE}
	refs(refPrefix: "refs/heads/", first: 100) { nodes { name } }
	ref(qualifiedName: "refs/heads/main") { compare(headRef: "preview") { aheadBy } }
	open: pullRequests(states: OPEN, first: 100) { nodes {
		number title createdAt headRefName baseRefName mergeStateStatus
		reviewThreads(first: 100) { nodes { isResolved } }
		commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
			... on CheckRun { name conclusion } ... on StatusContext { context state }
		} } } } } }
	} }
	unlabeled: pullRequests(states: MERGED, labels: ["autorelease: pending"], last: 5) { nodes { number } }
} }`;

const texts = (tree) => Object.fromEntries((tree?.entries ?? []).filter((e) => /\.ya?ml$/.test(e.name)).map((e) => [e.name, e.object.text]));

function readTemplate(version) {
	const query = `query($at: String!) { repository(owner: "travish", name: "git-flow") { object(expression: $at) ${TREE} } }`;
	return texts(graphql(query, { at: `${version}:.github/workflows` }).repository.object);
}

/** Alerts, or null when they are turned off. */
function readAlerts(api) {
	try {
		return restAll(`${api}/dependabot/alerts?state=open&per_page=100`);
	} catch (error) {
		if (/disabled/i.test(error.message)) return null;
		throw error;
	}
}

/** The last run of a workflow that ended in success or failure. Others were cancelled, skipped or are waiting. */
function lastRun(api, path) {
	const runs = rest("GET", `${api}/actions/workflows/${path}/runs?status=completed&per_page=30`).workflow_runs;
	return runs.find((r) => ["success", "failure", "timed_out", "startup_failure"].includes(r.conclusion));
}

function read(slug, shared) {
	const { owner, name } = parseRepo(slug);
	const api = `repos/${owner}/${name}`;
	const { repository: r } = graphql(QUERY, { owner, name });
	const workflows = { preview: texts(r.preview), main: texts(r.main) };
	const registered = rest("GET", `${api}/actions/workflows?per_page=100`).workflows.map((w) => ({ ...w, file: w.path.split("/").at(-1) }));
	const runs = registered.filter((w) => /^0[1-3]-/.test(w.file)).map((w) => lastRun(api, w.file));
	return {
		...shared,
		slug,
		isTemplate: slug === TEMPLATE,
		workflows,
		branches: r.refs.nodes.map((n) => n.name),
		ahead: r.ref?.compare?.aheadBy ?? 0,
		pulls: r.open.nodes,
		unlabeled: r.unlabeled.nodes,
		secrets: rest("GET", `${api}/actions/secrets?per_page=100`).secrets,
		variables: rest("GET", `${api}/actions/variables?per_page=30`).variables.map((v) => v.name),
		repo: rest("GET", api),
		mayApprove: rest("GET", `${api}/actions/permissions/workflow`).can_approve_pull_request_reviews,
		rulesets: restAll(`${api}/rulesets?includes_parents=false&per_page=100`).map(({ id }) => rest("GET", `${api}/rulesets/${id}`)),
		labels: restAll(`${api}/labels?per_page=100`),
		alerts: readAlerts(api),
		tokenCheck: registered.some((w) => w.file === "check-release-token.yml") ? lastRun(api, "check-release-token.yml") : null,
		workflowRuns: runs.filter(Boolean),
		disabled: registered.filter((w) => w.state !== "active" && w.file in workflows.preview).map((w) => w.name),
	};
}

/** Reads and judges one repository in a thread of its own, because the GitHub CLI calls block. */
function check(slug, shared) {
	return new Promise((resolve) => {
		const worker = new Worker(new URL(import.meta.url), { workerData: { slug, shared } });
		worker.once("message", resolve);
		worker.once("error", (error) => resolve({ slug, failed: error.message.split("\n")[0] }));
	});
}

async function main() {
	const { values } = parseArgs({ options: { repo: { type: "string", multiple: true } } });
	const slugs = values.repo ?? [TEMPLATE, ...JSON.parse(readFileSync(file("tools/update-project/projects.json"), "utf8"))];
	const latest = rest("GET", `repos/${TEMPLATE}/releases/latest`).tag_name;
	const wanted = { rulesets: readRulesets(file(".github/rulesets.json")), labels: readLabels(file(".github/labels.json")).wanted };
	const shared = { latest, template: readTemplate(latest), wanted };
	const reports = await Promise.all(slugs.map((slug) => check(slug, shared)));
	console.log(`git-flow ${latest}\n\n${format(reports)}`);
	if (reports.some((r) => r.failed || r.findings.some((f) => f.level === "error"))) process.exitCode = 1;
}

if (isMainThread) {
	try {
		await main();
	} catch (error) {
		console.error(`FAILED: ${error.message}`);
		process.exitCode = 1;
	}
} else parentPort.postMessage({ slug: workerData.slug, findings: judge(read(workerData.slug, workerData.shared)) });
