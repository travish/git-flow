import assert from "node:assert/strict";
import { test } from "node:test";
import { blockers, oldLabels, planIssue, planRenames } from "../issue-standard/map.mjs";

const issue = (labels, extra = {}) => ({ number: 1, title: "x", labels, type: null, priority: null, ...extra });

test("type labels become types", () => {
	assert.equal(planIssue(issue(["bug", "enhancement"])).type, "Bug");
	assert.equal(planIssue(issue(["feature"])).type, "Feature");
	assert.equal(planIssue(issue(["enhancement"], { title: "feat(data): x" })).type, "Feature");
	assert.equal(planIssue(issue(["enhancement"], { title: "chore(release): x" })).type, "Task");
	assert.equal(planIssue(issue(["enhancement"], { title: "spike(x): y" })).type, "Task");
	assert.equal(planIssue(issue(["enhancement"], { title: "Chores app" })).type, "Feature");
	for (const l of ["todo", "chore", "documentation"]) assert.equal(planIssue(issue([l])).type, "Task");
});

test("priority labels become priorities, and missing ones stay blank", () => {
	assert.equal(planIssue(issue(["p0-critical"])).priority, "Urgent");
	assert.equal(planIssue(issue(["priority: P1"])).priority, "High");
	assert.equal(planIssue(issue(["p3-low"])).priority, "Low");
	assert.equal(planIssue(issue(["bug"])).priority, undefined);
});

test("existing values are kept, and an override wins over labels", () => {
	assert.deepEqual(planIssue(issue(["bug", "p1-high"], { type: "Task", priority: "Low" })), {});
	assert.deepEqual(planIssue(issue([])), { unresolved: true });
	assert.deepEqual(planIssue(issue([]), "Bug"), { type: "Bug", overridden: true });
	assert.equal(planIssue(issue(["enhancement"]), "Task").type, "Task");
	assert.equal(planIssue(issue(["bug"], { type: "Bug" }), "Task").type, undefined);
});

test("area labels are renamed unless the new name is taken", () => {
	const l = (...names) => names.map((name) => ({ name }));
	assert.deepEqual(planRenames(l("area:ui", "area: call", "bug")), [{ from: "area:ui", to: "area: ui" }]);
	assert.deepEqual(planRenames(l("area:ui", "area: ui")), []);
	assert.deepEqual(oldLabels(l("bug", "docs", "parity", "security")), ["bug", "docs"]);
});

test("a label can't be deleted while something depends on it", () => {
	assert.equal(blockers("bug", [issue(["bug"])]).length, 1);
	assert.equal(blockers("bug", [issue(["bug"], { type: "Bug" })]).length, 0);
	assert.equal(blockers("p1-high", [issue(["p1-high"], { priority: "Low" })]).length, 1);
	assert.equal(blockers("p1-high", [issue(["p1-high"], { priority: "High" })]).length, 0);
	assert.equal(blockers("wontfix", [issue(["wontfix"], { type: "Bug" })]).length, 1);
	assert.equal(blockers("bug", [issue(["bug"], { type: "Bug", isPullRequest: true })]).length, 1);
	assert.equal(blockers("docs", [issue(["docs", "documentation"])]).length, 0);
});
