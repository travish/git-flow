import assert from "node:assert/strict";
import { test } from "node:test";
import { needsAttention, setVersion } from "../update-project/versions.mjs";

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
