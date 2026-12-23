import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { carryMessage, matters, plan, visibleTypes } from "../../.github/scripts/carry.mjs";

/** A repository with release 1.0.0 from January 3, whose 'preview' is read as origin/preview. */
function repository(t) {
	const dir = mkdtempSync(join(tmpdir(), "carry-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	let day = 0;
	const git = (...args) => {
		const date = `2026-01-${String(day).padStart(2, "0")}T00:00:00Z`;
		return execFileSync("git", args, { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } }).trim();
	};
	const commit = (on, message) => {
		day = on;
		git("commit", "--quiet", "--allow-empty", "--message", message);
		return git("rev-parse", "HEAD");
	};
	const merge = (on, branch) => {
		day = on;
		git("merge", "--quiet", "--no-ff", "--message", `Merge ${branch}`, branch);
	};
	const planNow = () => {
		git("update-ref", "refs/remotes/origin/preview", "preview");
		return plan(dir);
	};
	git("init", "--quiet", "--initial-branch", "preview");
	git("config", "user.name", "Test");
	git("config", "user.email", "test@example.com");
	writeFileSync(join(dir, ".release-please-manifest.json"), '{ ".": "1.0.0" }');
	writeFileSync(join(dir, "release-please-config.json"), '{ "packages": { ".": {} } }');
	git("add", ".");
	commit(1, "feat: first");
	git("branch", "early");
	commit(3, "chore(main): production release 1.0.0");
	return { git, commit, merge, planNow };
}

test("carry: does nothing before the first release or when nothing is skipped", (t) => {
	const { git, commit, planNow } = repository(t);
	assert.match(planNow().reason, /no tag for 1\.0\.0/);
	git("tag", "1.0.0");
	commit(4, "feat: later");
	assert.match(planNow().reason, /No unreleased changes/);
});

test("carry: lists changes from a branch started before the release, once", (t) => {
	const { git, commit, merge, planNow } = repository(t);
	git("tag", "1.0.0");
	git("switch", "--quiet", "early");
	const skipped = commit(2, "feat: early work\n\nDetails.\n\nCo-Authored-By: Someone <a@example.com>");
	commit(2, "chore: tidy");
	commit(4, "fix: after the release");
	git("switch", "--quiet", "preview");
	merge(5, "early");

	const { commits, parent } = planNow();
	assert.deepEqual(commits.map((c) => c.sha), [skipped]);
	assert.equal(parent, git("rev-parse", "preview"));
	const message = carryMessage(commits);
	assert.ok(message.endsWith("BEGIN_NESTED_COMMIT\nfeat: early work\n\nDetails.\nEND_NESTED_COMMIT"));

	commit(6, message);
	assert.match(planNow().reason, /No unreleased changes/);
});

test("carry: lists them again after another release, without the commit that listed them before", (t) => {
	const { git, commit, merge, planNow } = repository(t);
	git("tag", "v1.0.0");
	git("switch", "--quiet", "early");
	const first = commit(2, "feat!: early work");
	git("switch", "--quiet", "preview");
	merge(5, "early");
	commit(6, carryMessage(planNow().commits));
	const second = commit(7, "fix: waiting");

	// A hotfix is released from the old release, and merged back.
	git("switch", "--quiet", "--create", "main", "v1.0.0");
	commit(8, "fix: urgent");
	git("tag", "--delete", "v1.0.0");
	git("tag", "v1.0.0");
	git("switch", "--quiet", "preview");
	merge(9, "main");
	assert.deepEqual(planNow().commits.map((c) => c.sha).sort(), [first, second].sort());
});

test("carry: only commits that release-please lists or counts matter", () => {
	const visible = visibleTypes({ packages: { ".": {} } });
	for (const message of ["feat: a", "fix(ui): a", "chore!: a", "chore: a\n\nBREAKING CHANGE: b", "chore: a\n\nRelease-As: 2.0.0"]) assert.ok(matters(message, visible), message);
	for (const message of ["chore: a", "docs(readme): a", "Fixed something", "ci: feat: a"]) assert.ok(!matters(message, visible), message);
	const custom = visibleTypes({ packages: { ".": { "changelog-sections": [{ type: "docs", section: "Docs" }, { type: "feat", hidden: true }] } } });
	assert.deepEqual([matters("docs: a", custom), matters("feat: a", custom)], [true, false]);
});

test("carry: the build workflow skips the commit that lists changes again", () => {
	const workflow = readFileSync(new URL("../../.github/workflows/shared-build-release.yml", import.meta.url), "utf8");
	const start = /!startsWith\(github\.event\.head_commit\.message, '(.+)'\)/.exec(workflow)[1];
	assert.ok(carryMessage([{ sha: "a".repeat(40), message: "fix: a" }]).startsWith(start));
});
