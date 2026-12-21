// Brings every repository you own (forks and archived ones aside) onto the issue standard.
//
//   node tools/issue-standard/migrate.mjs account [--apply]   account-level types and fields
//   node tools/issue-standard/migrate.mjs backup <file>       save all issues and labels
//   node tools/issue-standard/migrate.mjs plan                show every change, make none
//   node tools/issue-standard/migrate.mjs apply               labels, types and priorities
//   node tools/issue-standard/migrate.mjs clean [--apply]     delete old labels nothing depends on
//
// Needs the `user` scope: gh auth refresh -h github.com -s user

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gh, graphql, rest, restAll } from "../../scripts/lib/github.mjs";
import { planLabels, readLabels } from "../../scripts/lib/labels.mjs";
import { AREA_COLOR, blockers, FIELDS, oldLabels, planIssue, planRenames, TYPES } from "./map.mjs";

const local = (path) => fileURLToPath(new URL(path, import.meta.url));
const { wanted } = readLabels(local("../../.github/labels.json"));
const overrides = JSON.parse(readFileSync(local("./overrides.json"), "utf8"));
const [command, ...rest_] = process.argv.slice(2);
const apply = rest_.includes("--apply");

// GitHub asks for writes to be made one at a time, with a pause between them.
const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 700);
function write(run) {
	run();
	pause();
}

const ITEMS = `
	pageInfo { hasNextPage endCursor }
	nodes { id number title state labels(first: 50) { nodes { name } }`;

function pages(owner, name, kind, extra) {
	const items = [];
	let after = null;
	do {
		const data = graphql(
			`query($owner: String!, $name: String!, $after: String) {
				repository(owner: $owner, name: $name) { ${kind}(first: 100, after: $after) { ${ITEMS} ${extra} } } }
			}`,
			{ owner, name, after },
		);
		const page = data.repository[kind];
		items.push(...page.nodes);
		after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
	} while (after);
	return items.map((i) => ({ ...i, labels: i.labels.nodes.map((l) => l.name) }));
}

function readRepo(owner, name) {
	const issues = pages(
		owner,
		name,
		"issues",
		`issueType { name } issueFieldValues(first: 25) { nodes {
			... on IssueFieldSingleSelectValue { name field { ... on IssueFieldSingleSelect { name } } } } }`,
	).map(({ issueType, issueFieldValues, ...issue }) => ({
		...issue,
		type: issueType?.name ?? null,
		priority: issueFieldValues?.nodes.find((v) => v.field?.name === "Priority")?.name ?? null,
	}));
	const pullRequests = pages(owner, name, "pullRequests", "").map((p) => ({ ...p, isPullRequest: true }));
	const labels = restAll(`repos/${owner}/${name}/labels?per_page=100`).map(({ name, color, description }) => ({
		name,
		color,
		description,
	}));
	return { name, labels, issues, pullRequests };
}

function repositories() {
	const list = JSON.parse(gh(["repo", "list", "--source", "--no-archived", "--limit", "500", "--json", "name,owner"]));
	return list.map((r) => ({ owner: r.owner.login, name: r.name }));
}

function account() {
	const types = rest("GET", "user/issue-types");
	const fields = rest("GET", "user/issue-fields");
	return { types, fields };
}

function planRepo(repo) {
	const renames = planRenames(repo.labels);
	const renamed = repo.labels.map((l) => ({ ...l, name: renames.find((r) => r.from === l.name)?.to ?? l.name }));
	const issues = repo.issues
		.map((issue) => ({ issue, plan: planIssue(issue, overrides[`${repo.name}#${issue.number}`]) }))
		.filter(({ plan }) => Object.keys(plan).length > 0);
	const recolor = renamed.filter((l) => l.name.startsWith("area: ") && l.color !== AREA_COLOR && !renames.some((r) => r.to === l.name));
	return { renames, recolor, labels: planLabels(renamed, wanted), issues, old: oldLabels(repo.labels) };
}

function runAccount() {
	const { types, fields } = account();
	for (const name of TYPES) {
		const type = types.find((t) => t.name === name);
		console.log(`type ${name}: ${type ? (type.is_enabled ? "ok" : "DISABLED, enable it in GitHub settings") : "MISSING"}`);
	}
	for (const extra of types.filter((t) => !TYPES.includes(t.name))) console.log(`type ${extra.name}: extra, left alone`);
	for (const field of FIELDS) {
		const found = fields.find((f) => f.name === field.name);
		const wantedNames = field.options.map((o) => o.name).join(", ");
		if (found) {
			// The API lists options by name; `priority` holds their real order.
			const names = (found.options ?? []).toSorted((a, b) => a.priority - b.priority).map((o) => o.name).join(", ");
			console.log(`field ${field.name}: ${names === wantedNames ? "ok" : `DIFFERENT options (${names}), wanted ${wantedNames}`}`);
		} else if (apply) {
			const options = field.options.map((o, i) => ({ ...o, priority: i + 1 }));
			write(() => rest("POST", "user/issue-fields", { ...field, options, data_type: "single_select", visibility: "restricted" }));
			console.log(`field ${field.name}: created`);
		} else console.log(`field ${field.name}: missing, would create with ${wantedNames}`);
	}
	for (const extra of fields.filter((f) => !FIELDS.some((w) => w.name === f.name))) console.log(`field ${extra.name}: extra, left alone`);
}

function runPlan() {
	const totals = {};
	const count = (key, n = 1) => (totals[key] = (totals[key] ?? 0) + n);
	for (const { owner, name } of repositories()) {
		const repo = readRepo(owner, name);
		const plan = planRepo(repo);
		console.log(`\n## ${name} (${repo.issues.length} issues, ${repo.pullRequests.length} pull requests)`);
		if (plan.renames.length) console.log(`rename labels: ${plan.renames.map((r) => `${r.from} -> ${r.to}`).join("; ")}`);
		if (plan.recolor.length) console.log(`recolor labels: ${plan.recolor.map((l) => l.name).join(", ")}`);
		if (plan.labels.create.length) console.log(`create labels: ${plan.labels.create.map((l) => l.name).join(", ")}`);
		if (plan.labels.update.length) console.log(`update labels: ${plan.labels.update.map((u) => u.from).join(", ")}`);
		for (const { issue, plan: p } of plan.issues) {
			const parts = [p.type && `type ${p.type}${p.overridden ? " (chosen by hand)" : ""}`, p.priority && `priority ${p.priority}`];
			if (p.addLabel) parts.push(`add label ${p.addLabel}`);
			if (p.unresolved) parts.push("NO TYPE FOUND");
			console.log(`  #${issue.number} ${issue.state.toLowerCase()} [${issue.labels.join(", ")}] => ${parts.filter(Boolean).join(", ")} | ${issue.title}`);
			if (p.type) count(`type ${p.type}`);
			if (p.priority) count(`priority ${p.priority}`);
			if (p.unresolved) count("unresolved");
		}
		// What would still block each deletion after the issue changes are made.
		const after = [
			...repo.issues.map((i) => {
				const p = planIssue(i, overrides[`${name}#${i.number}`]);
				return { ...i, type: i.type ?? p.type, priority: i.priority ?? p.priority, labels: [...i.labels, p.addLabel ?? ""] };
			}),
			...repo.pullRequests,
		];
		const kept = plan.old.map((l) => [l, blockers(l, after)]).filter(([, b]) => b.length);
		const deletable = plan.old.filter((l) => !kept.some(([k]) => k === l));
		if (deletable.length) console.log(`delete labels: ${deletable.join(", ")}`);
		for (const [l, b] of kept) console.log(`KEEP label ${l}: still used by ${b.map((i) => `#${i.number}`).join(", ")}`);
		count("labels created", plan.labels.create.length);
		count("labels updated", plan.labels.update.length + plan.renames.length + plan.recolor.length);
		count("labels deleted", deletable.length);
	}
	console.log("\n## Totals");
	for (const [key, n] of Object.entries(totals).sort()) console.log(`${key}: ${n}`);
}

function runApply() {
	const { types, fields } = account();
	const typeIds = Object.fromEntries(types.map((t) => [t.name, t.node_id]));
	const priority = fields.find((f) => f.name === "Priority");
	if (!priority || TYPES.some((t) => !typeIds[t])) throw new Error("Types or the Priority field are missing. Run 'account --apply' first.");
	// Option ids in the REST answer are numbers; GraphQL needs its own ids.
	const node = graphql(`query($id: ID!) { node(id: $id) { ... on IssueFieldSingleSelect { options { id name } } } }`, { id: priority.node_id }).node;
	const optionIds = Object.fromEntries(node.options.map((o) => [o.name, o.id]));

	for (const { owner, name } of repositories()) {
		const repo = readRepo(owner, name);
		const plan = planRepo(repo);
		const labelPath = (label) => `repos/${owner}/${name}/labels/${encodeURIComponent(label)}`;
		for (const r of plan.renames) write(() => rest("PATCH", labelPath(r.from), { new_name: r.to, color: AREA_COLOR }));
		for (const l of plan.recolor) write(() => rest("PATCH", labelPath(l.name), { color: AREA_COLOR }));
		for (const l of plan.labels.create) write(() => rest("POST", `repos/${owner}/${name}/labels`, l));
		for (const { from, to } of plan.labels.update)
			write(() => rest("PATCH", labelPath(from), { new_name: to.name, color: to.color, description: to.description }));
		for (const { issue, plan: p } of plan.issues) {
			// One request per issue, with the type and the priority as separate mutations in it.
			const mutations = [];
			if (p.type) mutations.push(`type: updateIssueIssueType(input: { issueId: "${issue.id}", issueTypeId: "${typeIds[p.type]}" }) { clientMutationId }`);
			if (p.priority)
				mutations.push(
					`priority: setIssueFieldValue(input: { issueId: "${issue.id}", issueFields: [{ fieldId: "${priority.node_id}", singleSelectOptionId: "${optionIds[p.priority]}" }] }) { clientMutationId }`,
				);
			if (mutations.length) write(() => graphql(`mutation { ${mutations.join("\n")} }`));
			if (p.addLabel) write(() => rest("POST", `repos/${owner}/${name}/issues/${issue.number}/labels`, { labels: [p.addLabel] }));
		}
		console.log(`${name}: ${plan.issues.length} issues updated`);
	}
}

function runClean() {
	for (const { owner, name } of repositories()) {
		const repo = readRepo(owner, name);
		for (const label of oldLabels(repo.labels)) {
			const users = blockers(label, [...repo.issues, ...repo.pullRequests]);
			if (users.length) console.log(`${name}: KEPT ${label}, still used by ${users.map((i) => `#${i.number}`).join(", ")}`);
			else if (apply) {
				write(() => rest("DELETE", `repos/${owner}/${name}/labels/${encodeURIComponent(label)}`));
				console.log(`${name}: deleted ${label}`);
			} else console.log(`${name}: would delete ${label}`);
		}
	}
}

function runBackup(file) {
	if (!file || existsSync(file)) throw new Error(file ? `${file} already exists.` : "Name a file to write.");
	const repos = repositories().map(({ owner, name }) => ({ owner, ...readRepo(owner, name) }));
	writeFileSync(file, `${JSON.stringify({ savedAt: new Date().toISOString(), repos }, null, 2)}\n`);
	console.log(`${file}: ${repos.length} repositories, ${repos.reduce((n, r) => n + r.issues.length, 0)} issues`);
}

const commands = { account: runAccount, backup: () => runBackup(rest_[0]), plan: runPlan, apply: runApply, clean: runClean };
if (!commands[command]) {
	console.error(`Usage: node tools/issue-standard/migrate.mjs ${Object.keys(commands).join("|")}`);
	process.exit(2);
}
try {
	commands[command]();
} catch (error) {
	console.error(error.message);
	process.exit(1);
}
