// Copies the scripts in .github/scripts into the shared workflows that run them. They are included there because a
// project's token may not be allowed to read this repository. Run it after changing one of those scripts.
//
// Usage: node tools/embed.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const GITHUB = fileURLToPath(new URL("../.github/", import.meta.url));
const COPIES = [
	["dedupe-changelog.mjs", "DEDUPE_SCRIPT", ["shared-build-release.yml"]],
	["review.mjs", "REVIEW_SCRIPT", ["shared-claude-review.yml", "shared-ollama-review.yml"]],
];

/** Returns [workflow path, its text now, its text with the current script] for every copy. */
export function copies() {
	return COPIES.flatMap(([script, marker, workflows]) => {
		const lines = readFileSync(`${GITHUB}scripts/${script}`, "utf8").trimEnd().split(/\r?\n/);
		const code = lines.map((line) => (line ? `          ${line}\n` : "\n")).join("");
		return workflows.map((name) => {
			const path = `${GITHUB}workflows/${name}`;
			const text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
			const parts = new RegExp(`(<<'${marker}'\\n)[\\s\\S]*?( {10}${marker}\\n)`);
			if (!parts.test(text)) throw new Error(`${name} has no ${marker} block.`);
			return [path, text, text.replace(parts, (_, start, end) => start + code + end)];
		});
	});
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	for (const [path, before, after] of copies()) if (before !== after) (writeFileSync(path, after), console.log(`Updated ${path}`));
}
