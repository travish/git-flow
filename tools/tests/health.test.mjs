import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { claudeTokenDays, format, judge } from "../health/judge.mjs";
import { SETTINGS } from "../../scripts/lib/settings.mjs";

const now = Date.parse("2026-12-23T12:00:00Z");
const ago = (days) => new Date(now - days * 86_400_000).toISOString();
const call = (version) => `uses: travish/git-flow/.github/workflows/shared-review.yml@${version}\nsecrets:\n  A: \${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}\n  B: \${{ secrets.CLAUDE_REVIEWER_KEY }}\n  C: \${{ secrets.GITHUB_TOKEN }}\n`;
const template = { "review.yml": call("x").replace("travish/git-flow/", "./").replace("@x", ""), "shared-review.yml": "" };
const release = (over) => ({
	number: 7, title: "chore(main): production release 1.2.0", createdAt: ago(1), headRefName: "release-please--branches--preview", baseRefName: "main",
	mergeStateStatus: "CLEAN", reviewThreads: { nodes: [] }, commits: { nodes: [{ commit: { statusCheckRollup: null } }] }, ...over,
});
const healthy = {
	slug: "me/app", latest: "2.0.0", template, workflows: { preview: { "review.yml": call("2.0.0") }, main: { "review.yml": call("2.0.0") } },
	secrets: [{ name: "CLAUDE_CODE_OAUTH_TOKEN", updated_at: ago(10) }, { name: "CLAUDE_REVIEWER_KEY", updated_at: ago(10) }], variables: ["CLAUDE_REVIEWER_ID"],
	tokenCheck: { conclusion: "success", created_at: ago(3) }, repo: { ...SETTINGS }, mayApprove: true, rulesets: [{ id: 1, name: "main", rules: [] }],
	labels: [{ name: "bug", color: "ff0000", description: "" }], branches: ["main", "preview", "develop"], wanted: { rulesets: [{ name: "main", rules: [] }], labels: [{ name: "bug", color: "ff0000", description: "" }] },
	pulls: [], unlabeled: [], ahead: 0, workflowRuns: [{ name: "build", conclusion: "success" }], disabled: [], alerts: [],
};
const look = (over) => judge({ ...healthy, ...over }, now).map((f) => `${f.level} ${f.area}: ${f.text}`);

test("health: a healthy project has no findings", () => {
	assert.deepEqual(look(), []);
	assert.match(format([{ slug: "me/app", findings: [] }]), /app +ok +ok +ok +ok +ok\n\nme\/app\n {2}All good\./);
});

test("health: finds old versions and missing workflows", () => {
	assert.deepEqual(look({ latest: "2.1.0" }), ["warning version: 'preview' uses 2.0.0, and 2.1.0 is out"]);
	assert.deepEqual(look({ workflows: { ...healthy.workflows, main: {} } }), ["note version: 'main' still uses none, until the next release"]);
	assert.deepEqual(look({ template: { ...template, "new.yml": "uses: ./.github/workflows/shared-new.yml\n", "shared-new.yml": "" } }), ["warning version: lacks new.yml"]);
	assert.match(look({ workflows: { preview: {}, main: {} } })[0], /^error version: doesn't call/);
	assert.deepEqual(look({ isTemplate: true, latest: "9.0.0" }), []);
});

test("health: finds missing keys, and tokens that expire soon", () => {
	assert.deepEqual(look({ secrets: [] }), ["error keys: CLAUDE_CODE_OAUTH_TOKEN is missing", "warning keys: CLAUDE_REVIEWER_KEY is missing"]);
	assert.deepEqual(look({ variables: [] }), ["warning keys: the variable CLAUDE_REVIEWER_ID is missing"]);
	const saved = (days) => look({ secrets: [{ ...healthy.secrets[0], updated_at: ago(days) }, healthy.secrets[1]] });
	assert.deepEqual([saved(334), saved(335), saved(364)], [[], ["warning keys: the Claude token expires in about 30 days"], ["warning keys: the Claude token expires in about 1 day"]]);
	assert.match(saved(365)[0], /^error keys: .*probably expired/);
	assert.match(look({ tokenCheck: { conclusion: "failure", created_at: ago(1), html_url: "u" } })[0], /^error keys: the last check of the release token failed/);
	assert.match(look({ tokenCheck: { conclusion: "success", created_at: ago(20) } })[0], /last checked 20 days ago/);
	assert.match(look({ tokenCheck: null })[0], /never checked/);
});

test("health: finds changed settings", () => {
	const found = look({ repo: { ...SETTINGS, allow_auto_merge: true }, mayApprove: false, rulesets: [], labels: [], branches: ["main", "preview"] });
	assert.deepEqual(found, [
		"error settings: the branch 'develop' is missing", "warning settings: changed: allow_auto_merge", "error settings: GitHub Actions may not create pull requests",
		"error settings: the ruleset 'main' is missing", "warning settings: missing or changed labels: bug",
	]);
	assert.deepEqual(look({ rulesets: [{ id: 1, name: "main", rules: [{ type: "deletion" }] }] }), ["warning settings: the ruleset 'main' was changed"]);
});

test("health: tells a stuck release from one that is waiting", () => {
	assert.deepEqual(look({ pulls: [release()] }), ["note releases: 1.2.0 (#7) is waiting for you"]);
	const checks = { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: [{ name: "ci", conclusion: "FAILURE" }, { name: "held", conclusion: "ACTION_REQUIRED" }, { context: "Vercel", state: "SUCCESS" }] } } } }] };
	const stuck = release({ createdAt: ago(20), mergeStateStatus: "DIRTY", reviewThreads: { nodes: [{ isResolved: false }, { isResolved: true }] }, commits: checks });
	assert.deepEqual(look({ pulls: [stuck] }), ["warning releases: 1.2.0 (#7) has conflicts; 1 open review thread; failed: ci; open for 20 days"]);
	assert.deepEqual(look({ pulls: [release({ headRefName: "main", baseRefName: "develop", createdAt: ago(5) })] }), ["warning releases: the sync into 'develop' (#7) has been open for 5 days"]);
	assert.deepEqual(look({ unlabeled: [{ number: 3 }], ahead: 1 }), ["error releases: #3 was merged but never published", "note releases: 1 commit in 'preview' without a release PR"]);
	assert.match(look({ workflowRuns: [{ name: "sync", conclusion: "failure", created_at: ago(1), html_url: "u" }] })[0], /^error releases: the last 'sync' run failed on 2026-12-22/);
});

test("health: sums up alerts by severity", () => {
	const alert = (severity, name) => ({ security_advisory: { severity }, dependency: { package: { name } } });
	assert.deepEqual(look({ alerts: [alert("critical", "a"), alert("critical", "a"), alert("high", "b"), alert("low", "c")] }), ["error alerts: 2 critical: a", "warning alerts: 1 high, in 1 package"]);
	assert.deepEqual(look({ alerts: null }), ["warning alerts: Dependabot alerts are off"]);
});

test("health: the weekly check uses the same dates for the Claude token", () => {
	const text = readFileSync(new URL("../../.github/workflows/shared-check-release-token.yml", import.meta.url), "utf8");
	assert.equal(claudeTokenDays(new Date(now).toISOString(), now), Number(/CLAUDE_DAYS: (\d+)/.exec(text)[1]));
	assert.match(text, /CLAUDE_WARN_DAYS: 30\n/);
});
