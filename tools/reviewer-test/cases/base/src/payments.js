import { randomUUID } from "node:crypto";

// Stands in for the payment provider in development.
export const provider = { charges: [], refunds: [], lostReplies: 0 };

function reply(value) {
	if (provider.lostReplies > 0) {
		provider.lostReplies--;
		throw new Error("The payment provider didn't answer in time.");
	}
	return value;
}

export async function charge(amount) {
	const id = randomUUID();
	provider.charges.push({ id, amount });
	return id;
}

/**
 * Pays back part of a charge. Every call moves money, also when its reply gets lost.
 * Calls with the same `idempotencyKey` move it only once.
 */
export async function refundCharge(chargeId, amount, { idempotencyKey } = {}) {
	const known = idempotencyKey && provider.refunds.find((r) => r.idempotencyKey === idempotencyKey);
	if (!known) provider.refunds.push({ chargeId, amount, idempotencyKey });
	return reply(true);
}
