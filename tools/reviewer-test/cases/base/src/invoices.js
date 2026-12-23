import { format } from "./money.js";
import { getOrder } from "./orders.js";

export async function getInvoice(user, id) {
	const order = await getOrder(user, id);
	return {
		number: `INV-${order.id}`,
		date: order.createdAt.slice(0, 10),
		lines: order.lines.map((line) => `${line.quantity} x ${line.name}: ${format(line.price * line.quantity)}`),
		total: format(order.total),
	};
}
