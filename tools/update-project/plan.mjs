import { pinCalls } from "../../scripts/init-project.mjs";

const CALL = /(uses: travish\/git-flow\/\.github\/workflows\/shared-[\w-]+\.yml@)([\w.-]+)/g;
const NAMES = /uses: (?:\.|travish\/git-flow)\/\.github\/workflows\/(shared-[\w-]+\.yml)/g;

/** The shared workflows that `text` calls, in a project or in git-flow itself. */
const sharedCalls = (text) => [...text.matchAll(NAMES)].map((m) => m[1]);

/** Points every call to a shared workflow in `text` at `version`. Also returns the versions it had. */
export function setVersion(text, version) {
	const from = new Set([...text.matchAll(CALL)].map((m) => m[2]));
	return { text: text.replace(CALL, `$1${version}`), from };
}

/** True when going from one release to the other may need changes in the project. */
export function needsAttention(from, to) {
	const major = (v) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split(".")[0] : null);
	return [...from].some((v) => major(v) === null || major(v) !== major(to));
}

/**
 * Works out the changes for a project. `project` and `template` map file names to the text of the
 * workflows in the project, and in git-flow at `version`. `add` names workflows the project should get.
 * With `addIfMissing`, the ones it already has are left alone instead of refused.
 */
export function planUpdate({ project, template, version, add = [], addIfMissing = false }) {
	const from = new Set();
	const moved = {};
	const removed = [];
	for (const [file, text] of Object.entries(project)) {
		const gone = sharedCalls(text).filter((name) => !(name in template));
		const result = setVersion(text, version);
		result.from.forEach((v) => from.add(v));
		if (gone.length > 0) {
			// Every job either calls a workflow or has a runner, so more of those means the file does something else too.
			if (text.match(/^\s*(- )?(uses|runs-on):/gm).length > gone.length)
				throw new Error(`git-flow ${version} doesn't have ${gone.join(", ")}, which '${file}' calls. The file does other things too, so change it by hand first.`);
			removed.push(file);
		} else if (result.text !== text) moved[file] = result.text;
	}

	// Compared by what they call, because a project may have renamed its files.
	const called = new Set(Object.values(project).flatMap(sharedCalls));
	const missing = Object.keys(template).filter((file) => {
		const calls = file.startsWith("shared-") ? [] : sharedCalls(template[file]);
		return calls.length > 0 && !calls.some((name) => called.has(name));
	});

	const added = {};
	for (const name of add) {
		const file = name.endsWith(".yml") ? name : `${name}.yml`;
		if (addIfMissing && !missing.includes(file) && sharedCalls(template[file] ?? "").length > 0) continue;
		if (!missing.includes(file))
			throw new Error(`Can't add '${file}'. Missing from the project: ${missing.join(", ") || "nothing"}.`);
		if (file in project) throw new Error(`Can't add '${file}', because the project has another file with that name.`);
		added[file] = pinCalls(template[file], version);
	}
	const secrets = new Set(Object.values(added).flatMap((text) => [...text.matchAll(/secrets\.(\w+)/g)].map((m) => m[1])));

	return { from, moved, removed, added, missing: missing.filter((file) => !(file in added)), secrets: [...secrets] };
}
