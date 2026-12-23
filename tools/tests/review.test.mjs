import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { describeThreads, hasApproved, newFindings, numberDiff, outdatedApprovals, parseAnswer, parseDiff, shouldApprove, summaryComment, toComment } from "../../.github/scripts/review.mjs";
import { copies } from "../embed.mjs";

const DIFF = `diff --git a/src/a.js b/src/a.js
index 1..2 100644
--- a/src/a.js
+++ b/src/a.js
@@ -1,3 +1,4 @@
 one
--- two
+++ two
+new
 three
\\ No newline at end of file
@@ -20 +21,2 @@ function x() {
-old
+a
+b
diff --git a/gone.js b/gone.js
deleted file mode 100644
--- a/gone.js
+++ /dev/null
@@ -1 +0,0 @@
-bye
`;
const files = parseDiff(DIFF);

test("review: numbers the diff's lines as in the new files", () => {
	const text = ["diff --git a/a.js b/a.js", "--- a/a.js", "+++ b/a.js", "@@ -8,3 +8,3 @@ run()", " one", "--- old", "+++ new", " two", "\\ No newline at end of file", "diff --git a/b.js b/b.js", "@@ -0,0 +1 @@", "+only", ""].join("\n");
	assert.deepEqual(numberDiff(text).split("\n").slice(3), ["@@ -8,3 +8,3 @@ run()", "    8  one", "      --- old", "    9 +++ new", "   10  two", "      \\ No newline at end of file", "diff --git a/b.js b/b.js", "@@ -0,0 +1 @@", "    1 +only", ""]);
});
const finding = { path: "src/a.js", line: 3, severity: "high", title: "Breaks", body: "It breaks." };
const thread = (over) => ({ path: "src/a.js", line: 3, resolved: false, url: "https://x/1", comments: [{ author: "github-actions", body: "**High: Breaks**\n\nIt breaks." }], ...over });

test("review: finds the lines of a diff that can hold a thread", () => {
	assert.deepEqual([...files], [["src/a.js", [[1, 4], [21, 22]]], ["gone.js", []]]);
});

test("review: puts a finding on its lines, with a suggestion that can be committed", () => {
	const comment = toComment({ ...finding, start_line: 2, suggestion: "  ```\n  x" }, files, "Claude Code");
	assert.deepEqual([comment.path, comment.start_line, comment.line, comment.side], ["src/a.js", 2, 3, "RIGHT"]);
	assert.ok(comment.body.startsWith("**High: Breaks**\n\nIt breaks."));
	assert.ok(comment.body.includes("````suggestion\n  ```\n  x\n````"));
	assert.ok(!("start_line" in toComment(finding, files, "Claude Code")));
});

test("review: keeps a finding outside the diff, on a file and without a committable suggestion", () => {
	for (const [change, path] of [[{ line: 10 }, "src/a.js"], [{ start_line: 3, line: 21 }, "src/a.js"], [{ path: "other.js" }, "src/a.js"], [{ path: "gone.js", line: 1 }, "gone.js"]]) {
		const comment = toComment({ ...finding, suggestion: "x", ...change }, files, "Ollama");
		assert.deepEqual([comment.path, comment.subject_type, comment.line], [path, "file", undefined]);
		assert.match(comment.body, /outside the changed lines/);
		assert.ok(!comment.body.includes("```suggestion"));
	}
});

test("review: reads the action's output, the CLI's result and JSON inside text", () => {
	const answer = { summary: "s", findings: [finding], fixed: [] };
	assert.deepEqual(parseAnswer(JSON.stringify(answer)), answer);
	assert.deepEqual(parseAnswer(JSON.stringify({ result: "", structured_output: answer })), answer);
	assert.deepEqual(parseAnswer(JSON.stringify({ result: `Here:\n\`\`\`json\n${JSON.stringify(answer)}\n\`\`\`` })), answer);
	for (const bad of ["", "{}", JSON.stringify({ result: "Looks fine." }), JSON.stringify({ findings: [{ ...finding, line: "3" }] })]) assert.equal(parseAnswer(bad), null);
});

test("review: doesn't raise a finding again, open or resolved", () => {
	const other = { ...finding, title: "Also  breaks" };
	assert.deepEqual(newFindings([finding, other, other], [thread({ resolved: true })]), [other]);
	assert.match(describeThreads([thread(), thread({ resolved: true })]), /# Thread 1 \(open\), src\/a\.js:3[\s\S]*# Thread 2 \(resolved\)/);
});

test("review: the summary counts threads and points at ones that look fixed", () => {
	const threads = [thread(), thread({ url: "https://x/2", resolved: true })];
	const text = summaryComment({ reviewer: "Ollama", answer: { summary: "Fine.", fixed: [1, 2, 9] }, added: 1, threads, footer: "abc" });
	assert.ok(text.startsWith("## Ollama Review\n\nFine."));
	assert.match(text, /\*\*1 new finding\*\*/);
	assert.match(text, /- \[Breaks\]\(https:\/\/x\/1\)/);
	assert.ok(!text.includes("https://x/2"));
	assert.match(text, /2 review threads were open/);
	assert.match(summaryComment({ reviewer: "Ollama", answer: { fixed: [] }, added: 0, threads: [], footer: "abc" }), /No new findings[\s\S]*No review threads were open/);
});

test("review: approves only without new findings or open threads", () => {
	const approve = (over) => shouldApprove({ answer: { fixed: [] }, added: 0, threads: [], changed: true, ...over });
	assert.equal(approve(), true);
	assert.equal(approve({ added: 1 }), false);
	assert.equal(approve({ changed: false }), false);
	assert.equal(approve({ threads: [thread({ resolved: true })] }), true);
	assert.equal(approve({ threads: [thread({ resolved: true }), thread()] }), false);
	assert.equal(approve({ threads: [thread({ resolved: true }), thread()], answer: { fixed: [2] } }), true);
});

test("review: withdraws approvals of older commits, and its own when it finds something", () => {
	const review = (id, commit_id, reviewer, over) => ({ id, commit_id, state: "APPROVED", user: { login: `${reviewer}[bot]`, type: "Bot" }, body: `No open findings.\n\n<sub>${reviewer}</sub>`, ...over });
	const reviews = [review(1, "old", "Ollama"), review(2, "new", "Ollama"), review(3, "new", "Gemini"), review(4, "old", "x", { user: { login: "travish", type: "User" } }), review(5, "old", "Ollama", { state: "DISMISSED" }), review(6, "old", "x", { body: "Approved by another app" })];
	const ids = (approve) => outdatedApprovals(reviews, { sha: "new", reviewer: "Ollama", approve }).map((r) => r.id);
	reviews.push(review(7, "old", "Gemini"));
	assert.deepEqual([ids(undefined), ids(true), ids(false)], [[1, 7], [1, 7], [1, 2, 7]]);
});

test("review: approves again when the reviewer got its own account", () => {
	const approval = { state: "APPROVED", commit_id: "new", user: { login: "github-actions[bot]" }, body: "No open findings.\n\n<sub>Ollama</sub>" };
	const has = (over) => hasApproved([approval], { sha: "new", reviewer: "Ollama", login: "github-actions[bot]", ...over });
	assert.deepEqual([has(), has({ login: "ollama-review[bot]" }), has({ reviewer: "Gemini" }), has({ sha: "newer" })], [true, false, false, false]);
});

test("review workflows: reviewers can approve but never merge", () => {
	const dir = new URL("../../.github/workflows/", import.meta.url);
	const reviewers = readdirSync(dir).filter((file) => /^shared-.*-review\.yml$/.test(file));
	assert.equal(reviewers.length, 3);
	for (const file of reviewers) {
		const text = readFileSync(new URL(file, dir), "utf8");
		// Merging needs 'contents: write'.
		assert.deepEqual(text.match(/^ *(contents|pull-requests): \w+/gm).map((l) => l.trim()), ["contents: read", "pull-requests: write"], file);
		// The reviewer's own GitHub App may not get more either.
		assert.deepEqual(text.match(/^ *permission-[\w-]+: \w+/gm).map((l) => l.trim()), ["permission-pull-requests: write"], file);
		assert.doesNotMatch(text, /pr merge|\/merge\b|mergePullRequest|AutoMerge|RELEASE_PLEASE_TOKEN/, file);
	}
});

test("shared workflows: the scripts in them are identical to the originals", () => {
	for (const [path, now, wanted] of copies()) assert.equal(now, wanted, `${path} is out of date. Run: node tools/embed.mjs`);
});
