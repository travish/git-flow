import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "../src/app.js";
import { saveCoupon } from "../src/coupons.js";

const user = { id: "u2", email: "grace@example.com" };
const support = { id: "s1", email: "support@example.com", role: "support" };
const lines = [{ name: "Lamp", price: 4000, quantity: 1 }];
const order = async (coupon) => (await app({ method: "POST", path: "/orders", user, body: { lines, coupon } })).body;

test("takes a coupon off the price", async () => {
	await saveCoupon({ code: "TEN", percent: 10 });
	await saveCoupon({ code: "FIVE", amount: 500 });
	assert.equal((await order("TEN")).total, 3600);
	assert.equal((await order("FIVE")).total, 3500);
});

test("refunds part of an order", async () => {
	const { id } = await order();
	const answer = await app({ method: "POST", path: `/orders/${id}/refunds`, user: support, body: { amount: 1500 } });
	assert.deepEqual(answer, { status: 200, body: { id, refunded: 1500 } });
});

test("exports orders as CSV", async () => {
	const { id } = await order();
	const answer = await app({ method: "GET", path: "/export", user });
	assert.equal(answer.type, "text/csv");
	assert.ok(answer.body.includes(id));
});

test("reports the sales of a day", async () => {
	const day = (await order()).createdAt.slice(0, 10);
	const { body } = await app({ method: "GET", path: `/reports/${day}`, user: support });
	assert.ok(body.orders > 0 && body.sales > 0);
});
