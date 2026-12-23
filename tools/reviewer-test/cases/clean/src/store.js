// Keeps JSON values by key. The hosted version talks to a database, so every call is async.

const MAX_PAGE = 100;
const values = new Map();
const queues = new Map();

/** Returns a copy of the value, or null. */
export async function get(key) {
	const value = values.get(key);
	return value === undefined ? null : structuredClone(value);
}

export async function set(key, value) {
	values.set(key, structuredClone(value));
}

/**
 * Replaces a value with what `change` returns for it. Changes to the same key run one after the other.
 * When `change` throws, the value stays as it was.
 */
export function update(key, change) {
	const run = (queues.get(key) ?? Promise.resolve()).then(async () => {
		const next = await change(await get(key));
		await set(key, next);
		return next;
	});
	queues.set(key, run.catch(() => {}));
	return run;
}

/**
 * Lists the values whose key starts with `prefix`, sorted by key, starting after the key `after`.
 * A page has at most MAX_PAGE items. `next` is the `after` of the following page, or null on the last one.
 */
export async function list(prefix, { after = "", limit = MAX_PAGE } = {}) {
	const keys = [...values.keys()].filter((key) => key.startsWith(prefix) && key > after).sort();
	const page = keys.slice(0, Math.min(limit, MAX_PAGE));
	return { items: await Promise.all(page.map(get)), next: page.length < keys.length ? page.at(-1) : null };
}

/** Goes through all values whose key starts with `prefix`, page by page. */
export async function* listAll(prefix) {
	let after = "";
	do {
		const page = await list(prefix, { after });
		yield* page.items;
		after = page.next;
	} while (after !== null);
}
