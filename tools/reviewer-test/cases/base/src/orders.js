import { randomUUID } from "node:crypto";
import { HttpError } from "./errors.js";
import { charge } from "./payments.js";
import { get, set } from "./store.js";

/** Creates and charges an order. `lines` are { name, price, quantity }. */
export async function createOrder(user, lines, now = new Date()) {
	if (!Array.isArray(lines) || lines.length === 0) throw new HttpError(400, "An order needs at least one line.");
	for (const { price, quantity } of lines)
		if (!Number.isInteger(price) || price < 0 || !Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, "A line has a wrong price or quantity.");
	const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
	const order = { id: randomUUID(), userId: user.id, email: user.email, lines, total, status: "open", createdAt: now.toISOString(), chargeId: await charge(total), refunded: 0 };
	await set(`order:${order.id}`, order);
	return order;
}

/** Returns an order of this user. Anyone else's looks as if it doesn't exist. */
export async function getOrder(user, id) {
	const order = await get(`order:${id}`);
	if (!order || order.userId !== user.id) throw new HttpError(404, "There is no such order.");
	return order;
}
