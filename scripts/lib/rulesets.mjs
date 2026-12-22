import { readFileSync } from "node:fs";

/** Reads .github/rulesets.json. */
export const readRulesets = (file) => JSON.parse(readFileSync(file, "utf8"));

/** True when `actual` has everything in `wanted`. GitHub may add settings of its own to objects. */
function covers(actual, wanted) {
	if (Array.isArray(wanted))
		return (
			Array.isArray(actual) &&
			actual.length === wanted.length &&
			wanted.every((w) => actual.some((a) => covers(a, w)))
		);
	if (wanted !== null && typeof wanted === "object")
		return actual !== null && typeof actual === "object" && Object.keys(wanted).every((k) => covers(actual[k], wanted[k]));
	return actual === wanted;
}

/** Compares a repository's rulesets with the wanted ones, by name. Never plans a deletion. */
export function planRulesets(existing, wanted) {
	const create = [];
	const update = [];
	for (const ruleset of wanted) {
		const found = existing.find((e) => e.name === ruleset.name);
		if (!found) create.push(ruleset);
		else if (!covers(found, ruleset)) update.push({ id: found.id, to: ruleset });
	}
	return { create, update };
}
