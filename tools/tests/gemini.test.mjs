import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createTools, review, send } from "../../.github/scripts/gemini.mjs";
import { SCHEMA } from "../../.github/scripts/review.mjs";

function checkout(t) {
	const parent = realpathSync(mkdtempSync(join(tmpdir(), "gemini-")));
	t.after(() => rmSync(parent, { recursive: true }));
	const root = join(parent, "repo");
	mkdirSync(join(root, "src"), { recursive: true });
	mkdirSync(join(root, ".review"));
	writeFileSync(join(parent, "secret.txt"), "secret");
	writeFileSync(join(root, "src/a.js"), "one\ntwo\nthree\n");
	writeFileSync(join(root, "long.txt"), "x\n".repeat(2500));
	writeFileSync(join(root, ".env"), "KEY=secret");
	writeFileSync(join(root, ".review/change.diff"), "diff");
	let links = true;
	try {
		symlinkSync(join(parent, "secret.txt"), join(root, "link.txt"));
	} catch {
		links = false; // Windows needs extra rights for this.
	}
	const git = (...args) => execFileSync("git", args, { cwd: root });
	git("init", "-q");
	git("add", "src", "long.txt", ...(links ? ["link.txt"] : []));
	return { tools: createTools(root), links };
}

test("gemini: lists, searches and reads the repository's files", (t) => {
	const { tools } = checkout(t);
	assert.equal(tools.list_files({ pattern: "*.js" }), "src/a.js\n");
	assert.equal(tools.search({ regex: "t(wo|en)" }), "src/a.js:2:two\n");
	assert.equal(tools.search({ regex: "nothing" }), "No matches.");
	assert.throws(() => tools.search({ regex: "(" }));
	assert.equal(tools.read_file({ path: "src/a.js" }), "1\tone\n2\ttwo\n3\tthree");
	assert.equal(tools.read_file({ path: "src/a.js", start: 2, end: 2 }), "2\ttwo\n[Lines 2 to 2 of 3.]");
	assert.match(tools.read_file({ path: "long.txt" }), /\[Lines 1 to 2000 of 2500\.\]$/);
	assert.match(tools.read_file({ path: "src/a.js", start: 9 }), /nothing to show. The file has 3 lines/);
	assert.equal(tools.read_file({ path: ".review/change.diff" }), "1\tdiff");
});

test("gemini: can't read anything outside the repository's files", (t) => {
	const { tools, links } = checkout(t);
	for (const path of ["../secret.txt", ".env", ".git/config", "/etc/passwd", "/proc/self/environ", ".review/../.env", "src"]) assert.throws(() => tools.read_file({ path }), /no such file/, path);
	assert.throws(() => tools.search({ regex: "secret", pattern: "../secret.txt" }));
	assert.equal(tools.search({ regex: "secret" }), "No matches.");
	if (links) assert.throws(() => tools.read_file({ path: "link.txt" }), /is a link/);
});

test("gemini: waits when the API is busy, and stops at once on other errors", async () => {
	const answers = [
		[503, "busy"],
		[429, '{"retryDelay": "7.2s"}'],
		[200, '{"ok":1}'],
	];
	const waits = [];
	const wait = async (ms) => waits.push(ms);
	const fetch = async (_, { headers }) => {
		assert.equal(headers["x-goog-api-key"], "k");
		const [status, body] = answers.shift();
		return new Response(body, { status });
	};
	assert.deepEqual(await send({}, { fetch, wait, key: "k" }), { ok: 1 });
	assert.deepEqual(waits, [10_000, 9_000]);
	answers.push([400, "bad key"]);
	await assert.rejects(send({}, { fetch, wait, key: "k" }), /400: bad key/);
	assert.equal(waits.length, 2);
	await assert.rejects(send({}, { fetch: async () => new Response("busy", { status: 503 }), wait, key: "k" }), /503/);
});

const good = { summary: "s", findings: [], fixed: [] };
const call = (name, args, id = "1") => ({ type: "function_call", id, name, arguments: args, signature: `sig-${id}` });

/** Runs a review against canned replies, and returns its result and the requests it made. */
async function run(replies, options) {
	const requests = [];
	const request = async (body) => {
		requests.push(structuredClone(body));
		return replies(requests.length);
	};
	const tools = { read_file: ({ path }) => { if (path === "no") throw new Error("Not there."); return path === "empty" ? "" : "text"; } };
	return { ...(await review({ model: "m", prompt: "p", schema: SCHEMA, tools, request, log: () => {}, ...options })), requests };
}

test("gemini: runs the tools, sends every step back unchanged and returns the review", async () => {
	const steps = [{ type: "thought", signature: "t" }, call("read_file", { path: "a" }, "1"), call("read_file", { path: "no" }, "2"), call("constructor", {}, "3"), call("read_file", { path: "empty" }, "4")];
	const usage = { total_input_tokens: 10, total_cached_tokens: 4, total_output_tokens: 2, total_thought_tokens: 1 };
	const { answer, used, requests } = await run((n) => (n === 1 ? { status: "requires_action", steps, usage } : { steps: [call("submit_review", good)], usage }));
	assert.deepEqual(answer, good);
	assert.deepEqual(used, { turns: 2, input: 20, cached: 8, output: 6 });
	assert.equal(requests[0].store, false);
	assert.deepEqual(requests[1].input.slice(1, 6), steps);
	assert.deepEqual(requests[1].input.slice(6).map((r) => [r.call_id, r.result[0].text, r.is_error]), [["1", "text", undefined], ["2", "Not there.", true], ["3", "There is no such tool.", true], ["4", "(empty)", undefined]]);
});

test("gemini: asks again for an invalid review or a plain answer", async () => {
	const replies = [{ steps: [call("submit_review", { findings: [{ path: "a" }] })] }, { steps: [{ type: "model_output", content: [{ type: "text", text: "Fine." }] }] }, { steps: [call("submit_review", good)] }];
	const { answer, requests } = await run((n) => replies[n - 1]);
	assert.deepEqual(answer, good);
	assert.match(requests[1].input.at(-1).result[0].text, /doesn't follow the schema/);
	assert.match(requests[2].input.at(-1).content[0].text, /Call submit_review/);
});

test("gemini: must finish when time or turns run out", async () => {
	const text = { steps: [{ type: "model_output", content: [{ type: "text", text: "Fine." }] }] };
	let clock = 0;
	const late = await run(() => text, { now: () => (clock += 21 * 60_000) });
	assert.deepEqual(late.answer, { result: "Fine." });
	assert.deepEqual(late.requests[0].generation_config.tool_choice.allowed_tools.tools, ["submit_review"]);
	await assert.rejects(run(() => ({ steps: [call("read_file", { path: "a" })] })), /returned no review/);
	await assert.rejects(run(() => ({ status: "failed" })), /Gemini stopped/);
});
