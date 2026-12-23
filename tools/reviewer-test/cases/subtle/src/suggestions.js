import { cached } from "./cache.js";
import { listAll } from "./store.js";

const HOUR = 60 * 60;
const SHOWN = 5;

/** Product names, the most ordered first. */
async function findPopular() {
	const counts = new Map();
	for await (const { lines } of listAll("order:")) for (const { name, quantity } of lines) counts.set(name, (counts.get(name) ?? 0) + quantity);
	return [...counts].sort(([, a], [, b]) => b - a).map(([name]) => name);
}

/** Popular products that the user hasn't bought yet. */
export async function getSuggestions(user) {
	const popular = await cached("popular", HOUR, findPopular);
	for await (const order of listAll("order:")) {
		if (order.userId !== user.id) continue;
		for (const { name } of order.lines) {
			const index = popular.indexOf(name);
			if (index !== -1) popular.splice(index, 1);
		}
	}
	return popular.slice(0, SHOWN);
}
