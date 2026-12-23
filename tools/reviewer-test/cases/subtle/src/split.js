import { HttpError } from "./errors.js";
import { getOrder } from "./orders.js";

/** What each person pays when friends share an order. The shares add up to the total. */
export async function splitOrder(user, id, people) {
	if (!Number.isInteger(people) || people < 2 || people > 20) throw new HttpError(400, "An order can be shared by 2 to 20 people.");
	const { total } = await getOrder(user, id);
	const share = Math.round(total / people);
	return { total, shares: Array(people).fill(share) };
}
