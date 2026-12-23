// Copies the scripts in .github/scripts into the shared workflows that run them. They are included there because a
// project's token may not be allowed to read this repository. Run it after changing one of those scripts.
//
// Usage: node tools/embed.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const GITHUB = fileURLToPath(new URL("../.github/", import.meta.url));
const SCRIPTS = { CARRY_SCRIPT: "carry.mjs", DEDUPE_SCRIPT: "dedupe-changelog.mjs", REVIEW_SCRIPT: "review.mjs", GEMINI_SCRIPT: "gemini.mjs" };
const COPIES = {
	"shared-build-release.yml": ["CARRY_SCRIPT", "DEDUPE_SCRIPT"],
	"shared-claude-review.yml": ["REVIEW_SCRIPT"],
	"shared-hotfix.yml": ["DEDUPE_SCRIPT"],
	"shared-gemini-review.yml": ["REVIEW_SCRIPT", "GEMINI_SCRIPT"],
	"shared-ollama-review.yml": ["REVIEW_SCRIPT"],
};

/** Returns [workflow path, its text now, its text with the current scripts] for every workflow. */
export function copies() {
	return Object.entries(COPIES).map(([name, markers]) => {
		const path = `${GITHUB}workflows/${name}`;
		const text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
		let updated = text;
		for (const marker of markers) {
			const lines = readFileSync(`${GITHUB}scripts/${SCRIPTS[marker]}`, "utf8").trimEnd().split(/\r?\n/);
			const code = lines.map((line) => (line ? `          ${line}\n` : "\n")).join("");
			const parts = new RegExp(`(<<'${marker}'\\n)[\\s\\S]*?( {10}${marker}\\n)`);
			if (!parts.test(updated)) throw new Error(`${name} has no ${marker} block.`);
			updated = updated.replace(parts, (_, start, end) => start + code + end);
		}
		return [path, text, updated];
	});
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	for (const [path, before, after] of copies()) if (before !== after) (writeFileSync(path, after), console.log(`Updated ${path}`));
}
