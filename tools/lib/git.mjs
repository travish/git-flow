import { spawnSync } from "node:child_process";

/** Runs `git` in `cwd` and returns its output. Throws on failure. */
export function git(cwd, ...args) {
	const result = spawnSync("git", args, { cwd, encoding: "utf8" });
	if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr || result.error?.message}`);
	return result.stdout.trim();
}
