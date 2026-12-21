// The rules for moving old labels to issue types and the Priority field. No network access.

export const TYPES = ["Bug", "Feature", "Task"];

export const FIELDS = [
	{
		name: "Priority",
		description: "How soon this should be done",
		options: [
			{ name: "Urgent", color: "red", description: "Drop everything" },
			{ name: "High", color: "orange", description: "Next up" },
			{ name: "Medium", color: "yellow", description: "Soon" },
			{ name: "Low", color: "gray", description: "Later or nice to have" },
		],
	},
	{
		name: "Effort",
		description: "How much work this is",
		options: [
			{ name: "High", color: "orange", description: "Days or more" },
			{ name: "Medium", color: "yellow", description: "About a day" },
			{ name: "Low", color: "green", description: "Hours or less" },
		],
	},
];

export const PRIORITY_LABELS = {
	"p0-critical": "Urgent",
	"p1-high": "High",
	"p2-normal": "Medium",
	"p3-low": "Low",
	"priority: P1": "High",
	"priority: P2": "Medium",
	"priority: P3": "Low",
};

/** Labels replaced by an issue type. `documentation` also implies Task, but it stays. */
export const TYPE_LABELS = ["bug", "enhancement", "feature", "todo", "chore"];

/** Labels with no replacement. They are only deleted when nothing uses them. */
export const RETIRED_LABELS = ["duplicate", "invalid", "wontfix", "ready", "in-progress"];

export const AREA_COLOR = "1d76db";

const has = (item, label) => item.labels.includes(label);

function typeFor(issue) {
	if (has(issue, "bug")) return "Bug";
	if (has(issue, "enhancement") || has(issue, "feature"))
		return /^(chore|docs|spike)\b/i.test(issue.title) ? "Task" : "Feature";
	if (["todo", "chore", "documentation", "docs"].some((l) => has(issue, l))) return "Task";
	return null;
}

/**
 * What to set on one issue. `override` is a type chosen by hand, and wins over the labels.
 * A type or priority that is already set is never overwritten.
 */
export function planIssue(issue, override) {
	const plan = {};
	if (!issue.type) {
		const type = override ?? typeFor(issue);
		if (type) plan.type = type;
		else plan.unresolved = true;
		if (override) plan.overridden = true;
	}
	if (!issue.priority) {
		const label = Object.keys(PRIORITY_LABELS).find((l) => has(issue, l));
		if (label) plan.priority = PRIORITY_LABELS[label];
	}
	if (has(issue, "docs") && !has(issue, "documentation")) plan.addLabel = "documentation";
	return plan;
}

/** Labels to rename: `area:x` becomes `area: x`. */
export function planRenames(labels) {
	return labels
		.filter((l) => /^area:\S/.test(l.name))
		.map((l) => ({ from: l.name, to: l.name.replace(/^area:/, "area: ") }))
		.filter(({ to }) => !labels.some((l) => l.name === to));
}

/** Old labels that exist in a repository. */
export function oldLabels(labels) {
	const old = [...TYPE_LABELS, ...Object.keys(PRIORITY_LABELS), "docs", ...RETIRED_LABELS];
	return labels.map((l) => l.name).filter((name) => old.includes(name));
}

/** Items that still depend on an old label. The label may only be deleted when this is empty. */
export function blockers(label, items) {
	return items.filter((item) => {
		if (!has(item, label)) return false;
		if (item.isPullRequest || RETIRED_LABELS.includes(label)) return true;
		if (label === "docs") return !has(item, "documentation");
		if (label in PRIORITY_LABELS) return item.priority !== PRIORITY_LABELS[label];
		return !item.type;
	});
}
