import { HttpError } from "./errors.js";
import { sendMail } from "./mailer.js";
import { format } from "./money.js";
import { refundCharge } from "./payments.js";
import { retry } from "./retry.js";
import { get, update } from "./store.js";

/** Pays back part of an order, or all of it. Only for the support team. */
export async function refundOrder(user, id, amount) {
	if (user.role !== "support") throw new HttpError(403, "Only support can give refunds.");
	if (!Number.isInteger(amount) || amount <= 0) throw new HttpError(400, "The amount must be a positive number of cents.");

	const order = await get(`order:${id}`);
	if (!order) throw new HttpError(404, "There is no such order.");
	if (order.refunded + amount > order.total) throw new HttpError(409, "This is more than what is left of the order.");

	// The provider is sometimes slow to answer.
	await retry(() => refundCharge(order.chargeId, amount));
	const saved = await update(`order:${id}`, (current) => ({ ...current, refunded: current.refunded + amount }));

	await Promise.all([sendMail(order.email, `We refunded ${format(amount)}`), sendMail("accounting@example.com", `Refund for ${id}`)]);
	return { id, refunded: saved.refunded };
}
