import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseRepo } from "../../scripts/lib/github.mjs";
import { sumUp, waitForChecks } from "../update-project/checks.mjs";
import { needsAttention, planUpdate, setVersion } from "../update-project/plan.mjs";

test("update-project: changes only calls to the shared workflows", () => {
	const call = (v) => `uses: travish/git-flow/.github/workflows/shared-pr-title.yml@${v}`;
	const text = `${call("4.0.0")}\n${call("abc123")}\n- uses: actions/checkout@v7\nuses: other/git-flow/.github/workflows/shared-pr-title.yml@1.0.0\n`;
	const result = setVersion(text, "4.1.0");
	assert.equal(result.text, text.replace(call("4.0.0"), call("4.1.0")).replace(call("abc123"), call("4.1.0")));
	assert.deepEqual(result.from, new Set(["4.0.0", "abc123"]));
	assert.equal(setVersion("on: push\n", "4.1.0").from.size, 0);
});

test("update-project: warns about major versions and unknown starting points", () => {
	assert.equal(needsAttention(new Set(["4.0.0"]), "4.2.1"), false);
	assert.equal(needsAttention(new Set(["4.0.0"]), "5.0.0"), true);
	assert.equal(needsAttention(new Set(["abc123"]), "4.0.0"), true);
});

const remote = (name, version) => `uses: travish/git-flow/.github/workflows/shared-${name}.yml@${version}\n`;
const local = (name) => `uses: ./.github/workflows/shared-${name}.yml\n`;
const template = {
	"01-build.yml": local("build"),
	"05-clean.yml": `${local("clean")}secrets:\n  KEY: \${{ secrets.KEY }}\n`,
	"ci.yml": "on: push\n",
	"shared-build.yml": "",
	"shared-clean.yml": "",
};

test("update-project: adds missing workflows, except skipped ones", () => {
	const project = { "build.yml": remote("build", "4.0.0"), "own.yml": "on: push\n" };
	const plan = planUpdate({ project, template, version: "4.1.0" });
	assert.deepEqual(plan.moved, { "build.yml": remote("build", "4.1.0") });
	assert.deepEqual(Object.keys(plan.added), ["05-clean.yml"]);
	assert.ok(plan.added["05-clean.yml"].startsWith(remote("clean", "4.1.0")));
	assert.deepEqual([plan.notAdded, plan.removed, plan.secrets], [[], [], ["KEY"]]);

	const without = planUpdate({ project, template, version: "4.1.0", skip: ["05-clean"] });
	assert.deepEqual([without.added, without.notAdded, without.secrets], [{}, ["05-clean.yml"], []]);
	for (const name of ["typo", "ci.yml", "shared-clean"]) assert.throws(() => planUpdate({ project, template, version: "4.1.0", skip: [name] }), /Can't skip/);
});

test("update-project: keeps a renamed workflow, and other files with the same name", () => {
	const plan = (project) => planUpdate({ project: { "01-build.yml": remote("build", "4.1.0"), ...project }, template, version: "4.1.0" });
	const renamed = plan({ "tidy.yml": remote("clean", "4.0.0") });
	assert.deepEqual([renamed.added, renamed.notAdded, renamed.moved], [{}, [], { "tidy.yml": remote("clean", "4.1.0") }]);
	const own = plan({ "05-clean.yml": "on: push\n" });
	assert.deepEqual([own.added, own.notAdded, own.moved], [{}, ["05-clean.yml"], {}]);
});

test("update-project: completes an update that is already open, once", () => {
	const project = { "01-build.yml": remote("build", "4.1.0") };
	const first = planUpdate({ project, template, version: "4.1.0" });
	assert.deepEqual([first.moved, Object.keys(first.added)], [{}, ["05-clean.yml"]]);
	const second = planUpdate({ project: { ...project, ...first.added }, template, version: "4.1.0" });
	assert.deepEqual([second.moved, second.added, second.removed], [{}, {}, []]);
});

test("update-project: replaces files the project never changed, and lists what others lack", () => {
	const old = { "05-clean.yml": local("clean"), "shared-clean.yml": "" };
	const plan = (text, file = "05-clean.yml") => planUpdate({ project: { "01-build.yml": remote("build", "4.0.0"), [file]: text }, template, version: "4.1.0", previous: { "4.0.0": old } });
	for (const text of [remote("clean", "4.0.0"), remote("clean", "4.0.0").replace("\n", "\r\n")]) {
		const same = plan(text);
		assert.deepEqual(same.refreshed, { "05-clean.yml": template["05-clean.yml"].replace(local("clean"), remote("clean", "4.1.0")) });
		assert.deepEqual([Object.keys(same.moved), same.byHand, same.secrets], [["01-build.yml"], [], ["KEY"]]);
	}
	const current = { "05-clean.yml": template["05-clean.yml"].replace(local("clean"), remote("clean", "4.1.0")).replaceAll("\n", "\r\n") };
	const again = planUpdate({ project: { "01-build.yml": remote("build", "4.1.0"), ...current }, template, version: "4.1.0", previous: { "4.1.0": template } });
	assert.deepEqual([again.moved, again.refreshed, again.byHand], [{}, {}, []]);

	const changed = plan(`# mine\n${remote("clean", "4.0.0")}`, "tidy.yml");
	assert.deepEqual([changed.refreshed, changed.byHand], [{}, ["tidy.yml: KEY"]]);
	assert.equal(changed.moved["tidy.yml"], `# mine\n${remote("clean", "4.1.0")}`);
});

test("update-project: the project list is valid", () => {
	const projects = JSON.parse(readFileSync(new URL("../update-project/projects.json", import.meta.url), "utf8"));
	assert.ok(projects.length > 0 && projects.every((slug) => parseRepo(slug)));
	assert.equal(new Set(projects).size, projects.length);
});

const run = (name, conclusion) => ({ __typename: "CheckRun", name, status: conclusion ? "COMPLETED" : "IN_PROGRESS", conclusion });
const pull = (checks, over) => ({
	state: "OPEN",
	mergeStateStatus: "CLEAN",
	reviewThreads: { nodes: [{ isResolved: true }] },
	commits: { nodes: [{ commit: { statusCheckRollup: checks && { contexts: { nodes: checks } } } }] },
	...over,
});

test("update-project: sums up the checks and threads of a pull request", () => {
	const passed = [run("checks", "SUCCESS"), run("skip", "SKIPPED"), { __typename: "StatusContext", context: "Vercel", state: "SUCCESS" }];
	assert.deepEqual(sumUp(pull(passed)), { done: true, ready: true, text: "ready to merge" });
	assert.deepEqual(sumUp(pull(null)), { done: false, ready: false, text: "no checks have started" });
	const mixed = sumUp(pull([...passed, run("e2e"), run("lint", "FAILURE")], { reviewThreads: { nodes: [{ isResolved: false }] } }));
	assert.deepEqual(mixed, { done: false, ready: false, text: "still running: e2e; failed: lint; 1 open review thread" });
	assert.match(sumUp(pull(passed, { mergeStateStatus: "BLOCKED" })).text, /can't be merged yet \(blocked\)/);
	assert.equal(sumUp(pull(passed, { mergeStateStatus: "UNKNOWN" })).done, false);
	assert.equal(sumUp(pull(passed, { state: "MERGED" })).text, "already merged");
});

test("update-project: ignores a cancelled run only when the check ran again", () => {
	const state = (...results) => sumUp(pull(results.map((r) => run("title", r)))).text;
	assert.equal(state("CANCELLED", "SUCCESS"), "ready to merge");
	assert.equal(state("CANCELLED", "FAILURE"), "failed: title");
	assert.equal(state("CANCELLED", null), "still running: title");
	assert.equal(state("CANCELLED"), "failed: title");
});

test("update-project: waits for checks that start late, survives errors and stops in time", async () => {
	const replies = { a: [[run("x", "SUCCESS")], [run("x", "SUCCESS"), run("late")], "error", [run("x", "SUCCESS"), run("late", "SUCCESS")]], b: [[run("slow")]] };
	let clock = 0;
	const reads = { a: 0, b: 0 };
	const read = (url) => {
		const reply = replies[url][Math.min(reads[url]++, replies[url].length - 1)];
		if (reply === "error") throw new Error("offline");
		return pull(reply);
	};
	const states = await waitForChecks(["a", "b"], { minutes: 3, read, sleep: async (ms) => (clock += ms), now: () => clock, log: () => {} });
	assert.deepEqual([states.get("a").text, states.get("b").text], ["ready to merge", "still running: slow"]);
	assert.deepEqual([reads.a, reads.b, clock], [5, 9, 180_000]);
});

test("update-project: a rollback removes workflows the older release doesn't have", () => {
	const older = { "01-build.yml": template["01-build.yml"], "shared-build.yml": "" };
	const project = { "01-build.yml": remote("build", "4.1.0"), "05-clean.yml": remote("clean", "4.1.0") };
	const plan = planUpdate({ project, template: older, version: "4.0.0" });
	assert.deepEqual(plan.removed, ["05-clean.yml"]);
	assert.deepEqual(plan.moved, { "01-build.yml": remote("build", "4.0.0") });
	assert.deepEqual([plan.added, plan.notAdded], [{}, []]);

	for (const extra of ["    runs-on: ubuntu-latest\n", `    ${remote("build", "4.1.0")}`]) {
		const mixed = { "05-clean.yml": `    ${remote("clean", "4.1.0")}${extra}` };
		assert.throws(() => planUpdate({ project: mixed, template: older, version: "4.0.0" }), /change it by hand/);
	}
});
