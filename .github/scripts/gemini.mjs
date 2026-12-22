// Asks a Gemini model for a review through the Gemini API, and writes its answer for review.mjs to post.
//
// Usage: node gemini.mjs <result.json>
// Needs GEMINI_API_KEY, MODEL, and the PROMPT and SCHEMA that 'review.mjs prepare' made. Run it in the checkout.
//
// The model can only list, search and read the files of the checkout. It calls the API directly because Google's own
// command-line tools don't fit: Gemini CLI is for enterprise licenses, and Antigravity CLI has no read-only mode.

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseAnswer } from "./review.mjs";

const API = "https://generativelanguage.googleapis.com/v1beta/interactions";
const MAX_TURNS = 60;
const MAX_MINUTES = 20;
const MAX_LINES = 2000;
const MAX_CHARS = 100_000;

const text = (description) => ({ type: "string", description });
const TOOLS = [
	{
		name: "list_files",
		description: "Lists the files in the repository.",
		parameters: { type: "object", properties: { pattern: text("Only list matching paths, such as src or *.ts") } },
	},
	{
		name: "search",
		description: "Searches the repository's files with an extended regular expression. Returns path:line:text.",
		parameters: { type: "object", required: ["regex"], properties: { regex: text("What to look for"), pattern: text("Only search matching paths, such as src or *.ts") } },
	},
	{
		name: "read_file",
		description: `Reads a file, with line numbers. Returns up to ${MAX_LINES} lines and says where to go on.`,
		parameters: { type: "object", required: ["path"], properties: { path: text("Path from the repository root"), start: { type: "integer", description: "First line, 1 by default" }, end: { type: "integer", description: "Last line" } } },
	},
];

const cut = (value) => (value.length > MAX_CHARS ? `${value.slice(0, MAX_CHARS)}\n[Cut off. Ask for less.]` : value);

/** The model's tools, for the checkout in `root`. They only reach tracked files and .review/. */
export function createTools(root) {
	const base = realpathSync(root);
	const git = (args) => {
		const run = spawnSync("git", ["-c", "core.quotePath=false", ...args], { cwd: base, encoding: "utf8", maxBuffer: 1 << 28, timeout: 30_000 });
		if (run.error) throw run.error;
		// 'git grep' exits with 1 when nothing matches.
		if (run.status > 1 || (run.status === 1 && run.stderr)) throw new Error(run.stderr.trim());
		return run.stdout;
	};
	const tracked = new Set(git(["ls-files", "-z"]).split("\0").filter(Boolean));

	return {
		list_files: ({ pattern }) => cut(git(["ls-files", "--", ...(pattern ? [pattern] : [])]) || "No files match."),
		search: ({ regex, pattern }) => cut(git(["grep", "-n", "-I", "-E", "-e", regex, "--", ...(pattern ? [pattern] : [])]) || "No matches."),
		read_file: ({ path, start = 1, end }) => {
			const file = resolve(base, path);
			const name = relative(base, file).split(sep).join("/");
			if (!tracked.has(name) && !/^\.review\/[a-z]+\.[a-z]+$/.test(name)) throw new Error("There is no such file in the repository.");
			// A tracked link could point outside the checkout.
			if (realpathSync(file) !== file) throw new Error("This path is a link, so it can't be read.");
			const lines = readFileSync(file, "utf8").replace(/\n$/, "").split("\n");
			const first = Math.max(1, start);
			const last = Math.min(lines.length, end ?? lines.length, first + MAX_LINES - 1);
			if (first > last) return `There is nothing to show. The file has ${lines.length} lines.`;
			const shown = lines.slice(first - 1, last).map((line, i) => `${first + i}\t${line}`).join("\n");
			if (shown.length > MAX_CHARS) return `${cut(shown)}\nThe file has ${lines.length} lines.`;
			return last < lines.length ? `${shown}\n[Lines ${first} to ${last} of ${lines.length}.]` : shown;
		},
	};
}

/** Sends one request. Waits and tries again when the API is busy or a rate limit is reached. */
export async function send(body, { fetch = globalThis.fetch, wait = sleep, key }) {
	for (let attempt = 1; ; attempt++) {
		let problem;
		let retry = true;
		let delay = Math.min(60, 5 * 2 ** attempt);
		try {
			const response = await fetch(API, {
				method: "POST",
				headers: { "content-type": "application/json", "x-goog-api-key": key },
				body: JSON.stringify(body),
				signal: AbortSignal.timeout(280_000),
			});
			const raw = await response.text();
			if (response.ok) return JSON.parse(raw);
			problem = `${response.status}: ${raw.slice(0, 600).replace(/\s+/g, " ")}`;
			retry = response.status === 429 || response.status >= 500;
			const asked = /"retryDelay":\s*"([\d.]+)s"/.exec(raw);
			if (asked) delay = Math.min(90, Math.ceil(Number(asked[1])) + 1);
		} catch (error) {
			problem = error.message;
		}
		if (!retry || attempt === 6) throw new Error(`The Gemini API answered ${problem}`);
		console.log(`Trying again in ${delay} seconds. The Gemini API answered ${problem}`);
		await wait(delay * 1000);
	}
}

/** Runs the review, and logs what the model looks at. The API refuses empty text, so nothing empty is sent. Returns the answer, or { result } with plain text when the model never gives a valid one. */
export async function review({ model, prompt, schema, tools, request, now = Date.now, log = console.log }) {
	const submit = { name: "submit_review", description: "Submits the finished review. Call it once, at the end.", parameters: schema };
	const declared = [...TOOLS, submit].map((tool) => ({ type: "function", ...tool }));
	const say = (message) => ({ type: "user_input", content: [{ type: "text", text: message }] });
	const input = [say(`${prompt}\n\nRead files with your tools, several at a time when you can. When you are done, call submit_review.`)];
	const deadline = now() + MAX_MINUTES * 60_000;
	const used = { turns: 0, input: 0, cached: 0, output: 0 };
	let words = "";

	for (let turn = 1; turn <= MAX_TURNS; turn++) {
		const last = turn > MAX_TURNS - 3 || now() > deadline;
		const reply = await request({
			model,
			store: false,
			input,
			tools: declared,
			...(last && { generation_config: { tool_choice: { allowed_tools: { mode: "any", tools: ["submit_review"] } } } }),
		});
		used.turns = turn;
		used.input += reply.usage?.total_input_tokens ?? 0;
		used.cached += reply.usage?.total_cached_tokens ?? 0;
		used.output += (reply.usage?.total_output_tokens ?? 0) + (reply.usage?.total_thought_tokens ?? 0);
		if (reply.status === "failed" || reply.status === "cancelled") throw new Error(`Gemini stopped: ${JSON.stringify(reply.error ?? reply.status)}`);

		// The steps must go back unchanged: they carry signatures that the API checks.
		const steps = reply.steps ?? [];
		input.push(...steps);
		const calls = steps.filter((step) => step.type === "function_call");
		if (calls.length === 0) {
			words = steps.flatMap((step) => (step.type === "model_output" ? (step.content ?? []) : [])).map((part) => part.text ?? "").join("") || words;
			if (last) break;
			input.push(say("Call submit_review with your findings, or go on with your tools if you aren't done."));
			continue;
		}
		for (const call of calls) {
			if (call.name !== "submit_review") log(`${turn}. ${call.name} ${JSON.stringify(call.arguments)}`);
			let result;
			let failed = false;
			try {
				if (call.name === "submit_review") {
					const answer = parseAnswer(JSON.stringify(call.arguments));
					if (answer) return { answer, used };
					throw new Error("The review doesn't follow the schema. Fix it and submit it again.");
				}
				if (!Object.hasOwn(tools, call.name)) throw new Error("There is no such tool.");
				result = tools[call.name](call.arguments ?? {});
			} catch (error) {
				failed = true;
				result = error.message;
			}
			input.push({ type: "function_result", name: call.name, call_id: call.id, result: [{ type: "text", text: result || "(empty)" }], ...(failed && { is_error: true }) });
		}
	}
	if (!words) throw new Error("Gemini returned no review.");
	return { answer: { result: words }, used };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const { GEMINI_API_KEY: key, MODEL: model, PROMPT: prompt, SCHEMA: schema } = process.env;
	try {
		if (!key) throw new Error("The GEMINI_API_KEY secret is missing. Add it with: gh secret set GEMINI_API_KEY");
		const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
		const request = async (body) => {
			try {
				return await send(body, { key });
			} catch (error) {
				// Sizes only, to find a part that the API refuses.
				const size = (step) => `${step.type}(${(step.content ?? step.result ?? []).map((part) => `${part.type}:${part.text?.length}`).join(",")})`;
				console.log(`Steps in the refused request: ${body.input.map(size).join(" ")}`);
				throw error;
			}
		};
		const { answer, used } = await review({ model, prompt, schema: JSON.parse(schema), tools: createTools(root), request });
		writeFileSync(process.argv[2], JSON.stringify(answer));
		console.log(`${model}: ${used.turns} turns, ${used.input} input tokens (${used.cached} cached), ${used.output} output tokens`);
	} catch (error) {
		console.log(`::error::No review from ${model}: ${error.message.replace(/\s+/g, " ")}`);
		process.exitCode = 1;
	}
}
