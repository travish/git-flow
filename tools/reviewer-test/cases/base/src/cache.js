const entries = new Map();

/** Returns the value kept under `key`, or loads it and keeps it for `seconds`. */
export async function cached(key, seconds, load, now = Date.now) {
	const entry = entries.get(key);
	if (entry && entry.until > now()) return entry.value;
	const value = await load();
	entries.set(key, { value, until: now() + seconds * 1000 });
	return value;
}
