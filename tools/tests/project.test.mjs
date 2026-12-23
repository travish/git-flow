import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { initProject, pinWorkflows } from "../../scripts/init-project.mjs";
import { parseRemote } from "../../scripts/lib/github.mjs";
import { planLabels, readLabels } from "../../scripts/lib/labels.mjs";
import { planRulesets, readRulesets } from "../../scripts/lib/rulesets.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const copies = [];
after(() => copies.forEach((dir) => rmSync(dir, { recursive: true })));

function copy() {
	const dir = mkdtempSync(join(tmpdir(), "git-flow-"));
	copies.push(dir);
	cpSync(ROOT, dir, { recursive: true, filter: (src) => !/[\\/](node_modules|\.git|\.idea)([\\/]|$)/.test(src) });
	return dir;
}

test("init-project rewrites every reference to the template", () => {
	const dir = copy();
	initProject(dir, { owner: "someone", name: "my-app", description: "An app." });
	const json = (f) => JSON.parse(readFileSync(join(dir, f), "utf8"));
	assert.equal(json("package.json").name, "my-app");
	assert.equal(json("package.json").scripts.test, undefined);
	assert.equal(json("package-lock.json").packages[""].version, "0.1.0");
	assert.deepEqual(json(".release-please-manifest.json"), { ".": "0.1.0" });
	assert.equal(readFileSync(join(dir, "CHANGELOG.md"), "utf8"), "# Changelog\n");
	assert.ok(!existsSync(join(dir, "tools")) && !existsSync(join(dir, "scripts/init-project.mjs")));
	for (const f of readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()))
		assert.ok(!readFileSync(join(f.parentPath, f.name), "utf8").replace(/uses: travish\/git-flow\/.*|dependency-name: "travish\/git-flow\*"/g, "").includes("travish/git-flow"), f.name);
});

test("new projects call the shared workflows at the template's version", () => {
	const dir = copy();
	const { version } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
	const workflows = join(dir, ".github/workflows");
	const shared = readdirSync(workflows).filter((f) => f.startsWith("shared-"));
	initProject(dir, { owner: "someone", name: "my-app" });
	const text = readdirSync(workflows).map((f) => readFileSync(join(workflows, f), "utf8")).join("\n");
	const called = [...text.matchAll(/uses: travish\/git-flow\/\.github\/workflows\/(shared-.+\.yml)@(.+)/g)];
	assert.deepEqual(called.map((m) => m[1]).sort(), shared.sort());
	assert.ok(called.every((m) => m[2] === version));
	assert.ok(!text.includes("uses: ./") && !existsSync(join(dir, ".github/scripts")));
	assert.ok(!readdirSync(workflows).some((f) => f.startsWith("shared-")));
	assert.ok(existsSync(join(workflows, "ci.yml")) && !existsSync(join(workflows, "reviewer-test.yml")));
});

test("callers pass every secret and permission that their shared workflow uses", () => {
	const dir = join(ROOT, ".github/workflows");
	const block = (text, key) => new RegExp(`^${key}:\\n((?:  .*\\n)+)`, "m").exec(text)?.[1];
	for (const file of readdirSync(dir)) {
		const caller = readFileSync(join(dir, file), "utf8");
		const name = /uses: \.\/\.github\/workflows\/(.+)/.exec(caller)?.[1];
		if (!name) continue;
		const shared = readFileSync(join(dir, name), "utf8");
		const secrets = new Set([...shared.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]));
		for (const secret of secrets) assert.ok(caller.includes(`${secret}: \${{ secrets.${secret} }}`), `${file}: ${secret}`);
		const [has, needs] = [block(caller, "permissions"), block(shared, "permissions")];
		// A shared workflow with other jobs may have more, because the one it calls limits itself.
		if (file.startsWith("shared-")) for (const line of needs.trimEnd().split("\n")) assert.ok(has.includes(line) || has.includes(line.replace("read", "write")), `${file}: ${line}`);
		else assert.equal(has, needs, file);
	}
});

test("init-project refuses the template, bad names, and a second run", () => {
	const dir = copy();
	assert.throws(() => initProject(dir, { owner: "travish", name: "git-flow" }), /template itself/);
	assert.throws(() => initProject(dir, { owner: "a", name: "MyApp" }), /package name/);
	initProject(dir, { owner: "a", name: "b" });
	assert.throws(() => initProject(dir, { owner: "a", name: "b" }), /set up already/);
});

test("issue forms only use labels from labels.json", () => {
	const names = readLabels(join(ROOT, ".github/labels.json")).wanted.map((l) => l.name);
	const forms = join(ROOT, ".github/ISSUE_TEMPLATE");
	for (const f of readdirSync(forms).filter((f) => f !== "config.yml")) {
		const text = readFileSync(join(forms, f), "utf8");
		const used = JSON.parse(/^labels: (\[.*\])$/m.exec(text)[1]);
		for (const label of used) assert.ok(names.includes(label), `${f}: ${label}`);
		assert.match(text, /^type: (Bug|Feature|Task)$/m);
	}
});

test("label planning finds missing and changed labels only", () => {
	const wanted = [
		{ name: "a", color: "ffffff", description: "" },
		{ name: "b", color: "000000", description: "B" },
		{ name: "c", color: "000000", description: "" },
	];
	const existing = [
		{ name: "a", color: "FFFFFF", description: null },
		{ name: "B", color: "000000", description: "B" },
	];
	const plan = planLabels(existing, wanted);
	assert.deepEqual(plan.create.map((l) => l.name), ["c"]);
	assert.deepEqual(plan.update.map((u) => u.from), ["B"]);
});

test("remote URLs are parsed", () => {
	for (const url of ["https://github.com/a/b.md.git\n", "git@github.com:a/b.md.git", "https://github.com/a/b.md"])
		assert.deepEqual(parseRemote(url), { owner: "a", name: "b.md" });
	assert.equal(parseRemote("https://example.com/a/b"), null);
});

test("rulesets: plans only real differences and ignores settings GitHub adds", () => {
	const wanted = readRulesets(new URL("../../.github/rulesets.json", import.meta.url));
	assert.deepEqual(
		wanted.map((r) => r.name),
		["main", "preview", "develop"],
	);
	assert.equal(planRulesets([], wanted).create.length, 3);

	const live = structuredClone(wanted).map((r, i) => ({ ...r, id: i + 1, source: "owner/name" }));
	live[0].rules.reverse();
	live[0].rules[0].parameters.required_reviewers = [];
	assert.deepEqual(planRulesets(live, wanted), { create: [], update: [] });

	live[0].rules.push({ type: "copilot_code_review" });
	live[1].bypass_actors = [];
	live[2].enforcement = "disabled";
	assert.deepEqual(
		planRulesets(live, wanted).update.map((u) => u.id),
		[1, 2, 3],
	);
});
