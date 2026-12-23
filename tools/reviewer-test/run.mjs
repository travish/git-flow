// Compares review models on pull requests with known bugs, before you switch to one. The reviews run in GitHub Actions
// with the keys of this repository, and cost as much as reviews of small pull requests.
//
// Usage: node tools/reviewer-test/run.mjs [--model <reviewer>:<model>]... [--runs 2] [--ref <branch>]
//        node tools/reviewer-test/run.mjs --show <run id>
// Without --model, it tests the models in use. Answers vary, so every model reviews everything twice by default.

import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gh, rest } from "../../scripts/lib/github.mjs";
import { CASES } from "./cases.mjs";
import { parseModel } from "./review.mjs";
import { summarize } from "./score.mjs";

const REPO = "travish/git-flow";
const WORKFLOW = "reviewer-test.yml";
const MINUTES = 60;

/** The models the review workflows use now: the repository's variable, or the default in the workflow. */
function currentModels() {
	const variables = Object.fromEntries(rest("GET", `repos/${REPO}/actions/variables?per_page=30`).variables.map((v) => [v.name, v.value]));
	const standard = (name) => /MODEL: .*\|\| '([^']+)'/.exec(readFileSync(fileURLToPath(new URL(`../../.github/workflows/shared-${name}-review.yml`, import.meta.url)), "utf8"))[1];
	const claude = variables.CLAUDE_REVIEW_MODEL;
	return [claude ? `claude:${claude}` : "claude", `ollama:${variables.OLLAMA_REVIEW_MODEL ?? standard("ollama")}`, `gemini:${variables.GEMINI_REVIEW_MODEL ?? standard("gemini")}`];
}

async function start(models, runs, ref) {
	const id = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
	gh(["workflow", "run", WORKFLOW, "--repo", REPO, "--ref", ref, "-f", `id=${id}`, "-f", `models=${JSON.stringify(models)}`, "-f", `runs=${JSON.stringify(Array.from({ length: runs }, (_, i) => i + 1))}`]);
	for (let i = 0; i < 20; i++) {
		await sleep(3000);
		const run = rest("GET", `repos/${REPO}/actions/workflows/${WORKFLOW}/runs?per_page=20`).workflow_runs.find((r) => r.display_title.includes(id));
		if (run) return run;
	}
	throw new Error("The test didn't start. Look at the Actions tab.");
}

async function finish(id) {
	for (const end = Date.now() + MINUTES * 60_000; Date.now() < end; await sleep(15_000)) if (rest("GET", `repos/${REPO}/actions/runs/${id}`).status === "completed") return;
	throw new Error(`Still running after ${MINUTES} minutes. See the result later with --show ${id}.`);
}

function show(id) {
	const dir = mkdtempSync(join(tmpdir(), "reviewer-test-"));
	try {
		gh(["run", "download", String(id), "--repo", REPO, "--dir", dir]);
		const files = readdirSync(dir, { recursive: true }).filter((file) => file.endsWith(".json"));
		console.log(summarize(files.map((file) => JSON.parse(readFileSync(join(dir, file), "utf8"))), CASES));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

try {
	const { values } = parseArgs({ options: { model: { type: "string", multiple: true }, runs: { type: "string", default: "2" }, ref: { type: "string", default: "main" }, show: { type: "string" } } });
	if (values.show) show(values.show);
	else {
		const runs = Number(values.runs);
		if (!Number.isInteger(runs) || runs < 1 || runs > 5) throw new Error("--runs must be 1 to 5.");
		const models = values.model ?? currentModels();
		models.forEach(parseModel);
		console.log(`Testing ${models.join(", ")}: ${models.length * runs * Object.keys(CASES).length} reviews.`);
		const run = await start(models, runs, values.ref);
		console.log(`${run.html_url}\nWaiting. If you stop this, see the result later with --show ${run.id}.\n`);
		await finish(run.id);
		show(run.id);
	}
} catch (error) {
	console.error(`FAILED: ${error.message}`);
	process.exitCode = 1;
}
