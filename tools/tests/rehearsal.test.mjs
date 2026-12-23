import assert from "node:assert/strict";
import { test } from "node:test";
import { assertSandbox, nextMinor, nextPatch, noteProblems } from "../rehearsal/checks.mjs";

test("rehearsal: only runs against a sandbox", () => {
	assertSandbox({ owner: "travish", name: "git-flow-sandbox" });
	for (const name of ["git-flow", "sandbox", "my-sandbox-app"])
		assert.throws(() => assertSandbox({ owner: "travish", name }), /Refusing/);
});

test("rehearsal: a feature bumps the minor version", () => {
	assert.equal(nextMinor("0.1.0"), "0.2.0");
	assert.equal(nextMinor("1.9.3"), "1.10.0");
});

test("rehearsal: a hotfix bumps the patch version", () => {
	assert.equal(nextPatch("1.10.0"), "1.10.1");
	assert.equal(nextPatch("1.9.9"), "1.9.10");
});

test("rehearsal: notes must mention the change exactly once", () => {
	const line = "* rehearse release 1 ([abc1234](https://github.com/o/r/commit/abc))";
	assert.deepEqual(noteProblems(`### Features\n\n${line}\n`, "rehearse release 1"), []);
	assert.match(noteProblems(`${line}\n${line}`, "rehearse release 1")[0], /found 2/);
	assert.match(noteProblems("", "rehearse release 1")[0], /found 0/);
});
