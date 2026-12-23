// Decides what is wrong with a repository. Reads nothing itself, so it can be tested.

import { planLabels } from "../../scripts/lib/labels.mjs";
import { planRulesets } from "../../scripts/lib/rulesets.mjs";
import { planSettings } from "../../scripts/lib/settings.mjs";
import { planUpdate, secretsIn, setVersion } from "../update-project/plan.mjs";

const DAY = 86_400_000;
const STUCK_DAYS = 14;
const TOKEN_DAYS = 365;
const WARN_DAYS = 30;

const daysSince = (date, now) => Math.floor((now - Date.parse(date)) / DAY);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const versionsIn = (workflows) => [...new Set(Object.values(workflows).flatMap((text) => [...setVersion(text, "").from]))].sort();

/** When a token that Claude made with `claude setup-token` stops working, judged by when it was saved. */
export function claudeTokenDays(savedAt, now) {
	return TOKEN_DAYS - daysSince(savedAt, now);
}

function judgeVersion({ workflows, latest, template }, add) {
	const [preview, main] = [versionsIn(workflows.preview), versionsIn(workflows.main)];
	if (preview.length === 0) return add("error", "version", "doesn't call git-flow's shared workflows on 'preview'");
	const update = "node tools/update-project/run.mjs --all";
	if (preview.some((v) => v !== latest)) add("warning", "version", `'preview' uses ${preview.join(", ")}, and ${latest} is out`, update);
	else {
		const { added } = planUpdate({ project: workflows.preview, template, version: latest });
		if (Object.keys(added).length > 0) add("warning", "version", `lacks ${Object.keys(added).join(", ")}`, update);
	}
	if (main.join() !== preview.join()) add("note", "version", `'main' still uses ${main.join(", ") || "none"}, until the next release`);
}

function judgeKeys({ slug, workflows, secrets, variables, tokenCheck }, add, now) {
	const saved = new Map(secrets.map((s) => [s.name, s.updated_at]));
	const needed = new Set(Object.values(workflows.preview).flatMap(secretsIn));
	needed.delete("GITHUB_TOKEN");
	for (const name of needed) {
		const vital = ["RELEASE_PLEASE_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"].includes(name);
		if (!saved.has(name)) add(vital ? "error" : "warning", "keys", `${name} is missing`, `gh secret set ${name} --repo ${slug}`);
	}
	for (const name of [...needed].filter((n) => n.endsWith("_REVIEWER_KEY")).map((n) => n.replace(/KEY$/, "ID")))
		if (!variables.includes(name)) add("warning", "keys", `the variable ${name} is missing`, `gh variable set ${name} --repo ${slug}`);

	if (saved.has("CLAUDE_CODE_OAUTH_TOKEN")) {
		const left = claudeTokenDays(saved.get("CLAUDE_CODE_OAUTH_TOKEN"), now);
		const fix = `claude setup-token, then gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo ${slug}`;
		if (left <= 0) add("error", "keys", "the Claude token was saved over a year ago, so it has probably expired", fix);
		else if (left <= WARN_DAYS) add("warning", "keys", `the Claude token expires in about ${plural(left, "day")}`, fix);
	}
	if (!tokenCheck) add("warning", "keys", "the release token was never checked", `gh workflow run check-release-token.yml --repo ${slug}`);
	else if (tokenCheck.conclusion !== "success") add("error", "keys", `the last check of the release token failed: ${tokenCheck.html_url}`);
	else if (daysSince(tokenCheck.created_at, now) > STUCK_DAYS) add("warning", "keys", `the release token was last checked ${daysSince(tokenCheck.created_at, now)} days ago`, `gh workflow run check-release-token.yml --repo ${slug}`);
}

function judgeSettings({ slug, repo, mayApprove, rulesets, labels, branches, wanted }, add) {
	const fix = `node scripts/setup-repo.mjs --repo ${slug}`;
	for (const branch of ["main", "preview", "develop"]) if (!branches.includes(branch)) add("error", "settings", `the branch '${branch}' is missing`, fix);
	const settings = Object.keys(planSettings(repo));
	if (settings.length > 0) add("warning", "settings", `changed: ${settings.join(", ")}`, fix);
	if (!mayApprove) add("error", "settings", "GitHub Actions may not create pull requests", fix);
	const rules = planRulesets(rulesets, wanted.rulesets);
	for (const { name } of rules.create) add("error", "settings", `the ruleset '${name}' is missing`, fix);
	for (const { to } of rules.update) add("warning", "settings", `the ruleset '${to.name}' was changed`, fix);
	const { create, update } = planLabels(labels, wanted.labels);
	const names = [...create.map((l) => l.name), ...update.map((l) => l.from)];
	if (names.length > 0) add("warning", "settings", `missing or changed labels: ${names.join(", ")}`, fix);
}

function judgeReleases({ pulls, unlabeled, ahead, workflowRuns, disabled }, add, now) {
	const releases = pulls.filter((pr) => pr.headRefName.startsWith("release-please--"));
	for (const pr of releases) {
		const why = [];
		const age = daysSince(pr.createdAt, now);
		const threads = pr.reviewThreads.nodes.filter((t) => !t.isResolved).length;
		const checks = pr.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? [];
		const failed = checks.filter((c) => ["FAILURE", "ERROR", "TIMED_OUT"].includes(c.conclusion ?? c.state)).map((c) => c.name ?? c.context);
		if (pr.baseRefName !== "main") why.push(`still points at '${pr.baseRefName}'`);
		if (pr.mergeStateStatus === "DIRTY") why.push("has conflicts");
		if (threads > 0) why.push(plural(threads, "open review thread"));
		if (failed.length > 0) why.push(`failed: ${[...new Set(failed)].join(", ")}`);
		if (age > STUCK_DAYS) why.push(`open for ${age} days`);
		if (why.length > 0) add("warning", "releases", `${pr.title.split(" ").at(-1)} (#${pr.number}) ${why.join("; ")}`);
		else add("note", "releases", `${pr.title.split(" ").at(-1)} (#${pr.number}) is waiting for you`);
	}
	for (const pr of pulls.filter((p) => p.headRefName === "main" && p.baseRefName === "develop")) {
		const age = daysSince(pr.createdAt, now);
		if (age > 2) add("warning", "releases", `the sync into 'develop' (#${pr.number}) has been open for ${age} days`);
	}
	// release-please opens no new release while one of these exists.
	for (const pr of unlabeled) add("error", "releases", `#${pr.number} was merged but never published`);
	if (ahead > 0 && releases.length === 0) add("note", "releases", `${plural(ahead, "commit")} in 'preview' without a release PR`);
	for (const run of workflowRuns) if (["failure", "timed_out", "startup_failure"].includes(run.conclusion)) add("error", "releases", `the last '${run.name}' run failed on ${run.created_at.slice(0, 10)}: ${run.html_url}`);
	for (const name of disabled) add("warning", "releases", `the workflow '${name}' is turned off`);
}

function judgeAlerts({ slug, alerts }, add) {
	if (!alerts) return add("warning", "alerts", "Dependabot alerts are off");
	const by = (severity) => alerts.filter((a) => a.security_advisory.severity === severity);
	const packages = (list) => [...new Set(list.map((a) => a.dependency.package.name))];
	const critical = by("critical");
	if (critical.length > 0) add("error", "alerts", `${critical.length} critical: ${packages(critical).join(", ")}`, `https://github.com/${slug}/security/dependabot`);
	const high = by("high");
	if (high.length > 0) add("warning", "alerts", `${high.length} high, in ${plural(packages(high).length, "package")}`);
}

export const AREAS = ["version", "keys", "settings", "releases", "alerts"];

/** Lists the findings about a repository, as { level, area, text, fix }. The template itself has no version to check. */
export function judge(state, now = Date.now()) {
	const findings = [];
	const add = (level, area, text, fix) => findings.push({ level, area, text, fix });
	if (!state.isTemplate) judgeVersion(state, add);
	judgeKeys(state, add, now);
	judgeSettings(state, add);
	judgeReleases(state, add, now);
	judgeAlerts(state, add);
	return findings;
}

/** The report as text: one line per repository, then what to look at. */
export function format(reports) {
	const mark = (findings) => (findings.some((f) => f.level === "error") ? "FIX" : findings.some((f) => f.level === "warning") ? "look" : "ok");
	const rows = [["", ...AREAS], ...reports.map(({ slug, findings, failed }) => [slug.split("/")[1], ...AREAS.map((area) => (failed ? "?" : mark(findings.filter((f) => f.area === area))))])];
	const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
	const lines = rows.map((row) => row.map((cell, i) => cell.padEnd(widths[i])).join("  ").trimEnd());
	for (const { slug, findings, failed } of reports) {
		lines.push("", slug);
		if (failed) lines.push(`  FIX   couldn't be read: ${failed}`);
		else if (findings.length === 0) lines.push("  All good.");
		for (const level of ["error", "warning", "note"])
			for (const f of (findings ?? []).filter((x) => x.level === level)) {
				lines.push(`  ${{ error: "FIX ", warning: "look", note: "note" }[level]}  ${f.area}: ${f.text}`);
				if (f.fix) lines.push(`        ${f.fix}`);
			}
	}
	return lines.join("\n");
}
