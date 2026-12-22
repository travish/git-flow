import assert from "node:assert/strict";
import { test } from "node:test";
import { describeThreads, newFindings, parseAnswer, parseDiff, summaryComment, toComment } from "../../.github/scripts/review.mjs";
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

test("shared workflows: the scripts in them are identical to the originals", () => {
	for (const [path, now, wanted] of copies()) assert.equal(now, wanted, `${path} is out of date. Run: node tools/embed.mjs`);
});
