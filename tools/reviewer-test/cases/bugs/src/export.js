import { HttpError } from "./errors.js";
import { get, list } from "./store.js";

const PAGE = 500;
const COLUMNS = ["id", "createdAt", "status", "total", "refunded"];

const toCsv = (orders) => ({
	type: "text/csv",
	file: [COLUMNS, ...orders.map((order) => COLUMNS.map((column) => order[column]))].map((row) => row.join(",")).join("\n"),
});

/** One order as a CSV file. */
export async function exportOrder(id) {
	const order = await get(`order:${id}`);
	if (!order) throw new HttpError(404, "There is no such order.");
	return toCsv([order]);
}

/** All orders of a user as a CSV file. */
export async function exportOrders(user) {
	const orders = [];
	let after = "";
	for (;;) {
		const { items } = await list("order:", { after, limit: PAGE });
		orders.push(...items.filter((order) => order.userId === user.id));
		if (items.length < PAGE) break;
		after = `order:${items.at(-1).id}`;
	}
	return toCsv(orders);
}
