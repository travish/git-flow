import { pinCalls } from "../../scripts/init-project.mjs";

const CALL = /(uses: travish\/git-flow\/\.github\/workflows\/shared-[\w-]+\.yml@)([\w.-]+)/g;
const NAMES = /uses: (?:\.|travish\/git-flow)\/\.github\/workflows\/(shared-[\w-]+\.yml)/g;

/** The shared workflows that `text` calls, in a project or in git-flow itself. */
const sharedCalls = (text) => [...text.matchAll(NAMES)].map((m) => m[1]);

/** The names of the secrets that a workflow uses. */
export const secretsIn = (text) => [...new Set([...text.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]))];

// Git for Windows can check files out with other line endings than they have in the repository.
const unix = (text) => text.replace(/\r\n/g, "\n");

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
 * workflows in the project, and in git-flow at `version`. Workflows the project doesn't have are added, except
 * the ones named in `skip` and those whose name the project uses for another file. Both are in `notAdded`.
 * `previous` maps the versions the project uses to git-flow's workflows at that version. A file that the project
 * never changed is replaced by the new one. Others keep their changes, and `byHand` lists the secrets they lack.
 */
export function planUpdate({ project, template, version, previous = {}, skip = [] }) {
	const from = new Set();
	const moved = {};
	const removed = [];
	const refreshed = {};
	const byHand = [];
	for (const [file, text] of Object.entries(project)) {
		const gone = sharedCalls(text).filter((name) => !(name in template));
		const result = setVersion(text, version);
		result.from.forEach((v) => from.add(v));
		if (gone.length > 0) {
			// Every job either calls a workflow or has a runner, so more of those means the file does something else too.
			if (text.match(/^\s*(- )?(uses|runs-on):/gm).length > gone.length)
				throw new Error(`git-flow ${version} doesn't have ${gone.join(", ")}, which '${file}' calls. The file does other things too, so change it by hand first.`);
			removed.push(file);
			continue;
		}
		const source = Object.keys(template).find((name) => !name.startsWith("shared-") && sharedCalls(template[name])[0] === sharedCalls(text)[0]);
		if (result.from.size > 0 && source) {
			const wanted = pinCalls(template[source], version);
			const unchanged = [...result.from].some((v) => previous[v]?.[source] && unix(pinCalls(previous[v][source], v)) === unix(text));
			if (unchanged) {
				if (unix(wanted) !== unix(result.text)) refreshed[file] = wanted;
			} else {
				const lacks = secretsIn(wanted).filter((name) => !secretsIn(text).includes(name));
				if (lacks.length > 0) byHand.push(`${file}: ${lacks.join(", ")}`);
			}
		}
		if (result.text !== text && !refreshed[file]) moved[file] = result.text;
	}

	// Compared by what they call, because a project may have renamed its files.
	const called = new Set(Object.values(project).flatMap(sharedCalls));
	const missing = Object.keys(template).filter((file) => {
		const calls = file.startsWith("shared-") ? [] : sharedCalls(template[file]);
		return calls.length > 0 && !calls.some((name) => called.has(name));
	});

	const skipped = skip.map((name) => (name.endsWith(".yml") ? name : `${name}.yml`));
	const unknown = skipped.filter((file) => file.startsWith("shared-") || sharedCalls(template[file] ?? "").length === 0);
	if (unknown.length > 0) throw new Error(`Can't skip ${unknown.join(", ")}: git-flow ${version} has no such workflow for projects.`);
	const wanted = missing.filter((file) => !skipped.includes(file) && !(file in project));
	const added = Object.fromEntries(wanted.map((file) => [file, pinCalls(template[file], version)]));
	const known = new Set(Object.values(project).flatMap(secretsIn));
	const secrets = new Set([...Object.values(added).flatMap(secretsIn), ...Object.values(refreshed).flatMap(secretsIn).filter((name) => !known.has(name))]);

	return { from, moved, refreshed, byHand, removed, added, notAdded: missing.filter((file) => !(file in added)), secrets: [...secrets] };
}
