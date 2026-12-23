import { HttpError } from "./errors.js";
import { percent, subtract } from "./money.js";
import { get, set } from "./store.js";

/**
 * Saves a coupon: { code, percent } or { code, amount }, with an optional `expires`.
 * That is the last day the coupon can be used, such as "2026-03-31".
 */
export async function saveCoupon(coupon) {
	await set(`coupon:${coupon.code}`, coupon);
}

export async function findCoupon(code, now) {
	const coupon = typeof code === "string" ? await get(`coupon:${code}`) : null;
	if (!coupon) throw new HttpError(400, "There is no such coupon.");
	if (coupon.expires && new Date(coupon.expires) < now) throw new HttpError(400, "This coupon has expired.");
	return coupon;
}

/** The price after the coupon. */
export function applyCoupon(total, coupon) {
	const discount = coupon.percent ? percent(total, coupon.percent) : coupon.amount;
	return subtract(total, discount);
}
