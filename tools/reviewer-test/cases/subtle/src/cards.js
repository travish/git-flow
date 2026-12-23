import { randomBytes, randomUUID } from "node:crypto";
import { HttpError } from "./errors.js";
import { sendMail } from "./mailer.js";
import { format } from "./money.js";
import { charge, refundCharge } from "./payments.js";
import { retry } from "./retry.js";
import { listAll, set, update } from "./store.js";

const MONTHS = 6;
const WEEK = 7 * 24 * 60 * 60 * 1000;

const keyOf = (userId, code) => `card:${userId}:${code}`;

/** The same day some months later, or the last day of that month when it has no such day. */
function addMonths(date, months) {
	const result = new Date(date);
	result.setUTCMonth(result.getUTCMonth() + months);
	return result;
}

function checkUsable(card, now) {
	if (!card) throw new HttpError(404, "There is no such card.");
	if (card.returned || new Date(card.expires) <= now) throw new HttpError(409, "This card can't be used any more.");
}

export async function buyCard(user, amount, now = new Date()) {
	if (!Number.isInteger(amount) || amount < 500 || amount > 50_000) throw new HttpError(400, "A card has $5 to $500.");
	const code = randomBytes(8).toString("hex");
	const card = { code, userId: user.id, email: user.email, amount, balance: amount, expires: addMonths(now, MONTHS).toISOString(), chargeId: await charge(amount), returned: false };
	await set(keyOf(user.id, code), card);
	return card;
}

/** The cards of a user. */
export async function listCards(user) {
	const cards = [];
	for await (const { code, balance, expires } of listAll(`card:${user.id}`)) cards.push({ code, balance, expires });
	return cards;
}

/** Moves money between two cards of a user. It then lasts as long as the card it is on. */
export async function moveBalance(user, from, to, amount, now = new Date()) {
	if (!Number.isInteger(amount) || amount <= 0) throw new HttpError(400, "The amount must be a positive number of cents.");
	if (from === to) throw new HttpError(400, "Choose two different cards.");
	const source = await update(keyOf(user.id, from), async (current) => {
		checkUsable(current, now);
		if (current.balance < amount) throw new HttpError(409, "There isn't enough money on this card.");
		await update(keyOf(user.id, to), (target) => {
			checkUsable(target, now);
			return { ...target, balance: target.balance + amount };
		});
		return { ...current, balance: current.balance - amount };
	});
	return { from, to, left: source.balance };
}

/** Takes back a card that still has its full amount, and pays the customer back. */
export async function returnCard(user, code, now = new Date()) {
	await update(keyOf(user.id, code), async (card) => {
		checkUsable(card, now);
		if (card.balance !== card.amount) throw new HttpError(409, "This card doesn't have its full amount.");
		await retry(() => refundCharge(card.chargeId, card.amount, { idempotencyKey: randomUUID() }));
		return { ...card, balance: 0, returned: true };
	});
	return { code, returned: true };
}

/** Reminds owners in the last week of a card, once per card. A mail that fails is tried again the next night. */
export async function remindOwners(now = new Date()) {
	for await (const card of listAll("card:")) {
		const left = new Date(card.expires) - now;
		if (card.reminded || card.balance === 0 || left <= 0 || left > WEEK) continue;
		try {
			await sendMail(card.email, `Your card with ${format(card.balance)} expires soon`);
		} catch {
			continue;
		}
		await update(keyOf(card.userId, card.code), (current) => ({ ...current, reminded: true }));
	}
}
