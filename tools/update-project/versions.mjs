const CALL = /(uses: travish\/git-flow\/\.github\/workflows\/shared-[\w-]+\.yml@)([\w.-]+)/g;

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
