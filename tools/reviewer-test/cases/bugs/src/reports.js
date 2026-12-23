import { cached } from "./cache.js";
import { HttpError } from "./errors.js";
import { list } from "./store.js";

async function findOrders(matches) {
	const orders = [];
	let after = "";
	do {
		const page = await list("order:", { after });
		orders.push(...page.items.filter(matches));
		after = page.next;
	} while (after);
	return orders;
}

/** What a customer spent this month, for the top of their account page. */
export async function getSummary(user, now = new Date()) {
	const month = now.toISOString().slice(0, 7);
	return cached(`summary:${month}`, 60, async () => {
		const orders = await findOrders((order) => order.userId === user.id && order.createdAt.startsWith(month));
		return { month, orders: orders.length, spent: orders.reduce((sum, order) => sum + order.total - order.refunded, 0) };
	});
}

/** The sales of a day, such as 2026-03-31. Support keeps this open on a screen, so it may be up to five minutes old. */
export async function getDailyReport(user, day) {
	if (user.role !== "support") throw new HttpError(403, "Only support can see reports.");
	return cached(`report:${day}`, 5 * 60 * 1000, async () => {
		const totals = (await findOrders((order) => order.createdAt.startsWith(day))).map((order) => order.total);
		totals.sort();
		return { day, orders: totals.length, sales: totals.reduce((sum, total) => sum + total, 0), median: totals[Math.floor(totals.length / 2)] ?? 0 };
	});
}
