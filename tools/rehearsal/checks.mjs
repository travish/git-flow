// The parts of the rehearsal that need no network, so they can be tested.

/** Refuses any repository that isn't clearly a sandbox, because the rehearsal merges pull requests. */
export function assertSandbox({ owner, name }) {
	if (!name.endsWith("-sandbox"))
		throw new Error(`Refusing to run against '${owner}/${name}': the repository name must end in '-sandbox'.`);
}

/** The version release-please should pick after a `feat` commit. */
export function nextMinor(version) {
	const [major, minor] = version.split(".").map(Number);
	return `${major}.${minor + 1}.0`;
}

/** The version release-please should pick for a hotfix. */
export function nextPatch(version) {
	const [major, minor, patch] = version.split(".").map(Number);
	return `${major}.${minor}.${patch + 1}`;
}

/** Lists what is wrong with release notes that should mention `summary` once. */
export function noteProblems(notes, summary) {
	const count = notes.split("\n").filter((line) => line.startsWith("* ") && line.includes(summary)).length;
	return count === 1 ? [] : [`expected one entry for '${summary}', found ${count}`];
}
