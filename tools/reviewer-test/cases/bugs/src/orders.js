import { randomUUID } from "node:crypto";
import { applyCoupon, findCoupon } from "./coupons.js";
import { HttpError } from "./errors.js";
import { charge } from "./payments.js";
import { get, set } from "./store.js";

/** Creates and charges an order. `lines` are { name, price, quantity }, and `code` is an optional coupon. */
export async function createOrder(user, lines, code, now = new Date()) {
	if (!Array.isArray(lines) || lines.length === 0) throw new HttpError(400, "An order needs at least one line.");
	for (const { price, quantity } of lines)
		if (!Number.isInteger(price) || price < 0 || !Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, "A line has a wrong price or quantity.");
	const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
	const total = code ? applyCoupon(subtotal, await findCoupon(code, now)) : subtotal;
	const order = { id: randomUUID(), userId: user.id, email: user.email, lines, subtotal, coupon: code ?? null, total, status: "open", createdAt: now.toISOString(), chargeId: await charge(total), refunded: 0 };
	await set(`order:${order.id}`, order);
	return order;
}

/** Returns an order of this user, or null. Anyone else's looks as if it doesn't exist. */
export async function getOrder(user, id) {
	const order = await get(`order:${id}`);
	return order?.userId === user.id ? order : null;
}
