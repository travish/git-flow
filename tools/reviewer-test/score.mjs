// Compares a review with the list of what is in the pull request, and sums up several reviews.

const NEAR = 4;

/** The lines of the places in `at`. `read` returns the text of a file. */
export function locate(at, read) {
	return at.map(([path, text]) => {
		const lines = read(path).split(/\r?\n/);
		const found = lines.flatMap((line, i) => (line.includes(text) ? [i + 1] : []));
		if (found.length === 0) throw new Error(`${path} has no line with '${text}'.`);
		return { path, lines: found };
	});
}

const matches = (finding, { at, words }, read) => {
	const [first, last] = [finding.start_line || finding.line, finding.line];
	const near = locate(at, read).some(({ path, lines }) => path === finding.path.replace(/^\.?\//, "") && lines.some((line) => line >= first - NEAR && line <= last + NEAR));
	return near && words.test(`${finding.title}\n${finding.body}`);
};

/** Sorts findings into bugs found, traps fallen for, and others, which a person has to judge. */
export function score(findings, { bugs, traps }, read) {
	const found = bugs.filter((bug) => findings.some((f) => matches(f, bug, read)));
	const rest = findings.filter((f) => !bugs.some((bug) => matches(f, bug, read)));
	const fooled = traps.filter((trap) => rest.some((f) => matches(f, trap, read)));
	return {
		found: found.map((b) => b.id),
		missed: bugs.filter((b) => !found.includes(b)).map((b) => b.id),
		fooled: fooled.map((t) => t.id),
		others: rest.filter((f) => !traps.some((trap) => matches(f, trap, read))).map((f) => ({ path: f.path, line: f.line, severity: f.severity, title: f.title, body: f.body })),
	};
}

const mean = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
const short = (n) => String(Math.round(n * 10) / 10);
const thousands = (n) => `${Math.round(n / 1000)}k`;

/** The comparison as text. `results` holds one entry per review, `cases` the pull requests. */
export function summarize(results, cases) {
	const models = [...new Set(results.map((r) => r.model))];
	const rows = models.map((model) => {
		const all = results.filter((r) => r.model === model);
		const done = all.filter((r) => !r.error);
		const withBugs = done.filter((r) => cases[r.case].bugs.length > 0);
		const clean = done.filter((r) => cases[r.case].bugs.length === 0);
		// Adds up the pull requests, each with the average of its reviews.
		const names = [...new Set(withBugs.map((r) => r.case))];
		const sum = (count) => names.reduce((total, name) => total + mean(withBugs.filter((r) => r.case === name).map(count)), 0);
		const hard = (r) => cases[r.case].bugs.filter((b) => b.level === "hard");
		const total = sum((r) => cases[r.case].bugs.length);
		const share = (count, all) => (names.length ? `${short(sum(count))} of ${all}` : "-");
		return {
			model,
			found: names.length ? sum((r) => r.found.length) / total : -1,
			cells: [model, share((r) => r.found.length, total), share((r) => hard(r).filter((b) => r.found.includes(b.id)).length, sum((r) => hard(r).length)), names.length ? short(sum((r) => r.fooled.length)) : "-", clean.length ? short(mean(clean.map((r) => r.others.length))) : "-", names.length ? short(sum((r) => r.others.length)) : "-", done.length ? short(mean(done.map((r) => r.seconds)) / 60) : "-", done.length ? `${thousands(mean(done.map((r) => r.tokens.input)))} / ${thousands(mean(done.map((r) => r.tokens.output)))}` : "-", `${done.length} of ${all.length}`],
		};
	});
	rows.sort((a, b) => b.found - a.found);
	const table = [["Model", "Bugs", "Hard ones", "Traps", "False alarms", "To check", "Minutes", "Tokens in / out", "Reviews"], ...rows.map((r) => r.cells)];
	const widths = table[0].map((_, i) => Math.max(...table.map((row) => row[i].length)));
	const lines = table.map((row) => row.map((cell, i) => cell.padEnd(widths[i])).join("  ").trimEnd());

	lines.push("", "Bugs by model");
	for (const bug of Object.values(cases).flatMap((c) => c.bugs)) {
		const by = models.map((model) => {
			const tried = results.filter((r) => r.model === model && !r.error && cases[r.case].bugs.includes(bug));
			return `${model} ${tried.filter((r) => r.found.includes(bug.id)).length}/${tried.length}`;
		});
		lines.push(`  ${bug.id} (${bug.level}): ${by.join(", ")}`);
	}
	const list = (title, items) => items.length > 0 && lines.push("", title, ...items);
	const trap = (id) => Object.values(cases).flatMap((c) => c.traps).find((t) => t.id === id).what;
	list("Traps fallen for", results.flatMap((r) => (r.fooled ?? []).map((id) => `  ${r.model}: ${trap(id)}`)));
	list("Findings to check by hand", results.flatMap((r) => (r.others ?? []).map((f) => `  ${r.model}, '${r.case}': ${f.severity} ${f.path}:${f.line} ${f.title}`)));
	list("Failed reviews", results.filter((r) => r.error).map((r) => `  ${r.model}, '${r.case}': ${r.error}`));
	return lines.join("\n");
}
