import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { dedupeNotes, parseShas } from "../../.github/scripts/dedupe-changelog.mjs";

const SCRIPT = fileURLToPath(new URL("../../.github/scripts/dedupe-changelog.mjs", import.meta.url));
const COMMIT = "a".repeat(40);
const MERGE = "b".repeat(40);
const entry = (text, sha) => `* ${text} ([${sha.slice(0, 7)}](https://github.com/o/r/commit/${sha}))`;

const NOTES = [
	"## [1.1.0](https://github.com/o/r/compare/1.0.0...1.1.0) (2026-01-01)",
	"",
	"### Features",
	"",
	`${entry("**api:** add search", COMMIT)}, closes [#4](https://github.com/o/r/issues/4)`,
	entry("**api:** add search", MERGE),
	"",
	`Text that mentions https://github.com/o/r/commit/${MERGE} is not an entry.`,
	"",
].join("\n");

test("dedupe: drops only the entry of the merge commit", () => {
	const { text, removed } = dedupeNotes(NOTES, new Set([MERGE]));
	assert.equal(removed, 1);
	assert.equal(text, NOTES.replace(`${entry("**api:** add search", MERGE)}\n`, ""));
	assert.deepEqual(dedupeNotes(text, new Set([MERGE])), { text, removed: 0 });
});

test("dedupe: leaves notes alone when no entry is a merge commit", () => {
	assert.deepEqual(dedupeNotes(NOTES, new Set()), { text: NOTES, removed: 0 });
	assert.deepEqual(dedupeNotes("", new Set([MERGE])), { text: "", removed: 0 });
});

test("dedupe: reads full SHAs only", () => {
	assert.deepEqual(parseShas(`${COMMIT}\r\n${MERGE}\nabc1234\n\n`), new Set([COMMIT, MERGE]));
});

test("dedupe: rewrites files from the command line, and refuses missing arguments", (t) => {
	const dir = mkdtempSync(join(tmpdir(), "dedupe-"));
	t.after(() => rmSync(dir, { recursive: true }));
	const [shas, notes] = [join(dir, "merges.txt"), join(dir, "notes.md")];
	writeFileSync(shas, `${MERGE}\n`);
	writeFileSync(notes, NOTES);
	const run = spawnSync(process.execPath, [SCRIPT, shas, notes], { encoding: "utf8" });
	assert.equal(run.status, 0, run.stderr);
	assert.match(run.stdout, /removed 1 duplicate/);
	assert.ok(!readFileSync(notes, "utf8").includes(`[${MERGE.slice(0, 7)}]`));
	assert.equal(spawnSync(process.execPath, [SCRIPT, shas]).status, 2);
});

test("dedupe: the copy in the shared workflow is identical to the script", () => {
	const workflow = readFileSync(new URL("../../.github/workflows/shared-build-release.yml", import.meta.url), "utf8");
	const copy = /<<'DEDUPE_SCRIPT'\n([\s\S]*?)\n {10}DEDUPE_SCRIPT\n/.exec(workflow)[1].replace(/^ {10}/gm, "");
	assert.equal(copy.trim(), readFileSync(SCRIPT, "utf8").trim());
});
