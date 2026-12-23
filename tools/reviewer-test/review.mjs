// Has one model review one of the test pull requests, as the review workflows would, and scores the result.
// .github/workflows/reviewer-test.yml runs this, because the keys are there.
//
// Usage: node tools/reviewer-test/review.mjs --model ollama:glm-5.4 --case bugs --out result.json

import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createTools, review, send } from "../../.github/scripts/gemini.mjs";
import { describeThreads, numberDiff, parseAnswer, PROMPT, SCHEMA } from "../../.github/scripts/review.mjs";
import { git } from "../lib/git.mjs";
import { CASES } from "./cases.mjs";
import { score } from "./score.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REVIEWERS = ["claude", "ollama", "gemini"];

/** Splits "ollama:glm-5.4". Only the first colon counts, because model names can have one too. Claude may have no model. */
export function parseModel(text) {
	const [, reviewer, model] = /^([a-z]+)(?::([\w.:/-]+))?$/.exec(text) ?? [];
	if (!REVIEWERS.includes(reviewer) || (!model && reviewer !== "claude")) throw new Error(`'${text}' isn't a model. Use claude, claude:<model>, ollama:<model> or gemini:<model>.`);
	return { reviewer, model };
}

/** Makes a repository with the pull request checked out, and .review/ as review.mjs prepares it. */
export function checkOut(name, dir) {
	const { title, body } = CASES[name];
	git(dir, "init", "--quiet", "--initial-branch", "main");
	for (const [key, value] of Object.entries({ "user.name": "Sam", "user.email": "sam@example.com", "core.autocrlf": "false", "commit.gpgsign": "false" })) git(dir, "config", key, value);
	cpSync(join(HERE, "cases/base"), dir, { recursive: true });
	git(dir, "add", "--all");
	git(dir, "commit", "--quiet", "--message", "chore: release 1.4.0");
	git(dir, "switch", "--quiet", "--create", "feature");
	cpSync(join(HERE, "cases", name), dir, { recursive: true });
	git(dir, "add", "--all");
	git(dir, "commit", "--quiet", "--message", title);
	mkdirSync(join(dir, ".review"));
	writeFileSync(join(dir, ".review/description.md"), `${title}\n\n${body}\n`);
	writeFileSync(join(dir, ".review/change.diff"), numberDiff(git(dir, "diff", "--no-ext-diff", "--no-color", "main...HEAD")));
	writeFileSync(join(dir, ".review/threads.md"), describeThreads([]));
}

/** Runs Claude Code, which also talks to Ollama, with the version and limits of the Ollama review. */
function runClaudeCode(dir, { reviewer, model }) {
	const workflow = readFileSync(join(HERE, "../../.github/workflows/shared-ollama-review.yml"), "utf8");
	const cli = /@anthropic-ai\/claude-code@[\d.]+/.exec(workflow)[0];
	const args = ["-y", cli, "--print", ...(model ? ["--model", model] : []), "--restricted", "--strict-mcp-config", "--tools", "Read,Grep,Glob", "--allowedTools", "Read,Grep,Glob", "--no-session-persistence", "--output-format", "json", "--json-schema", JSON.stringify(SCHEMA)];
	const env = { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
	if (reviewer === "ollama") Object.assign(env, { ANTHROPIC_BASE_URL: "https://ollama.com", ANTHROPIC_AUTH_TOKEN: env.OLLAMA_API_KEY, ANTHROPIC_API_KEY: "", ANTHROPIC_DEFAULT_HAIKU_MODEL: model });
	const run = spawnSync("npx", args, { cwd: dir, env, input: PROMPT, encoding: "utf8", maxBuffer: 1 << 28, timeout: 25 * 60_000 });
	if (run.error) throw run.error;
	let result = {};
	try {
		result = JSON.parse(run.stdout);
	} catch {
		// The error below says what came instead.
	}
	const answer = result.is_error === false && parseAnswer(run.stdout);
	if (!answer) throw new Error(String(result.result || result.subtype || run.stderr || "no output").replace(/\s+/g, " ").slice(0, 300));
	const { input_tokens: fresh = 0, cache_read_input_tokens: read = 0, cache_creation_input_tokens: written = 0, output_tokens: output = 0 } = result.usage ?? {};
	return { answer, tokens: { input: fresh + read + written, output }, used: Object.keys(result.modelUsage ?? {}) };
}

async function runGemini(dir, { model }) {
	const { answer, used } = await review({ model, prompt: PROMPT, schema: SCHEMA, tools: createTools(dir), request: (body) => send(body, { key: process.env.GEMINI_API_KEY }) });
	const parsed = parseAnswer(JSON.stringify(answer));
	if (!parsed) throw new Error("the answer isn't in the expected form");
	return { answer: parsed, tokens: { input: used.input, output: used.output }, used: [model] };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const { values } = parseArgs({ options: { model: { type: "string" }, case: { type: "string" }, out: { type: "string" } } });
	const model = parseModel(values.model);
	const dir = mkdtempSync(join(tmpdir(), "shop-"));
	checkOut(values.case, dir);
	const start = Date.now();
	const result = { model: values.model, case: values.case };
	try {
		const { answer, tokens, used } = await (model.reviewer === "gemini" ? runGemini(dir, model) : runClaudeCode(dir, model));
		const read = (path) => readFileSync(join(dir, path), "utf8");
		Object.assign(result, { used, tokens, seconds: Math.round((Date.now() - start) / 1000), ...score(answer.findings, CASES[values.case], read), findings: answer.findings });
	} catch (error) {
		// One failed review must not hide the others, so it is part of the result.
		result.error = error.message;
		console.log(`::error::No review from ${values.model}: ${error.message}`);
	}
	writeFileSync(values.out, JSON.stringify(result, null, "\t"));
	console.log(JSON.stringify({ ...result, findings: undefined }, null, 2));
}
