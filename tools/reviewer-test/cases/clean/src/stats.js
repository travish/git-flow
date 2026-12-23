import { HttpError } from "./errors.js";
import { listAll } from "./store.js";

/** How many orders have each status. Only for the support team. */
export async function countByStatus(user) {
	if (user.role !== "support") throw new HttpError(403, "Only support can see this.");
	const counts = {};
	for await (const { status } of listAll("order:")) counts[status] = (counts[status] ?? 0) + 1;
	return counts;
}
