import { readFileSync } from "node:fs";

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** Reads .github/labels.json. */
export function readLabels(file) {
	const { labels, projectLabels = [], removeWhenUnused = [] } = JSON.parse(readFileSync(file, "utf8"));
	return { wanted: [...labels, ...projectLabels], removeWhenUnused };
}

/** Compares a repository's labels with the wanted ones. Never plans a deletion. */
export function planLabels(existing, wanted) {
	const create = [];
	const update = [];
	for (const label of wanted) {
		const found = existing.find((e) => same(e.name, label.name));
		if (!found) create.push(label);
		else if (
			found.name !== label.name ||
			found.color.toLowerCase() !== label.color.toLowerCase() ||
			(found.description ?? "") !== label.description
		)
			update.push({ from: found.name, to: label });
	}
	return { create, update };
}
