import assert from "node:assert/strict";
import { test } from "node:test";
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

test("update-project: lists missing workflows, and adds only the ones asked for", () => {
	const project = { "build.yml": remote("build", "4.0.0"), "own.yml": "on: push\n" };
	const plan = planUpdate({ project, template, version: "4.1.0" });
	assert.deepEqual(plan.moved, { "build.yml": remote("build", "4.1.0") });
	assert.deepEqual(plan.missing, ["05-clean.yml"]);
	assert.deepEqual([plan.added, plan.removed, plan.secrets], [{}, [], []]);

	const adding = planUpdate({ project, template, version: "4.1.0", add: ["05-clean"] });
	assert.ok(adding.added["05-clean.yml"].startsWith(remote("clean", "4.1.0")));
	assert.deepEqual([adding.missing, adding.secrets], [[], ["KEY"]]);
});

test("update-project: refuses to add what isn't missing or would overwrite a file", () => {
	const plan = (project, add) => () => planUpdate({ project, template, version: "4.1.0", add: [add] });
	assert.throws(plan({ "build.yml": remote("build", "4.0.0") }, "01-build.yml"), /Missing from the project: 05-clean\.yml/);
	assert.throws(plan({ "05-clean.yml": "on: push\n" }, "05-clean.yml"), /another file with that name/);
});

test("update-project: a rollback removes workflows the older release doesn't have", () => {
	const older = { "01-build.yml": template["01-build.yml"], "shared-build.yml": "" };
	const project = { "01-build.yml": remote("build", "4.1.0"), "05-clean.yml": remote("clean", "4.1.0") };
	const plan = planUpdate({ project, template: older, version: "4.0.0" });
	assert.deepEqual(plan.removed, ["05-clean.yml"]);
	assert.deepEqual(plan.moved, { "01-build.yml": remote("build", "4.0.0") });
	assert.deepEqual(plan.missing, []);

	for (const extra of ["    runs-on: ubuntu-latest\n", `    ${remote("build", "4.1.0")}`]) {
		const mixed = { "05-clean.yml": `    ${remote("clean", "4.1.0")}${extra}` };
		assert.throws(() => planUpdate({ project: mixed, template: older, version: "4.0.0" }), /change it by hand/);
	}
});
