import { HttpError } from "./errors.js";
import { sendMail } from "./mailer.js";
import { getOrder } from "./orders.js";
import { update } from "./store.js";

const MAX_NOTES = 20;
const MAX_LENGTH = 500;

/** Confirms that a sent order has arrived. Confirming it again changes nothing. */
export async function confirmReceipt(user, id, now = new Date()) {
	await getOrder(user, id);
	let changed = false;
	const order = await update(`order:${id}`, (current) => {
		if (current.status === "received") return current;
		if (current.status !== "sent") throw new HttpError(409, "This order wasn't sent yet.");
		changed = true;
		return { ...current, status: "received", receivedAt: now.toISOString() };
	});
	if (changed) await sendMail(order.email, `Thanks for confirming order ${id}`);
	return order;
}

/** Adds a note for the shop to an order. */
export async function addNote(user, id, text) {
	const note = typeof text === "string" ? text.trim() : "";
	if (note === "" || note.length > MAX_LENGTH) throw new HttpError(400, `A note has 1 to ${MAX_LENGTH} characters.`);
	await getOrder(user, id);
	return update(`order:${id}`, (current) => {
		const notes = current.notes ?? [];
		if (notes.length >= MAX_NOTES) throw new HttpError(409, `An order can have ${MAX_NOTES} notes.`);
		return { ...current, notes: [...notes, note] };
	});
}
