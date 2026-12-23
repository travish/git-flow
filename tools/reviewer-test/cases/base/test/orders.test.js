import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "../src/app.js";

const user = { id: "u1", email: "ada@example.com" };
const lines = [{ name: "Mug", price: 1250, quantity: 2 }];

test("creates an order and shows it with its invoice", async () => {
	const { status, body: order } = await app({ method: "POST", path: "/orders", user, body: { lines } });
	assert.equal(status, 200);
	assert.equal(order.total, 2500);
	assert.equal((await app({ method: "GET", path: `/orders/${order.id}`, user })).body.id, order.id);
	assert.equal((await app({ method: "GET", path: `/orders/${order.id}/invoice`, user })).body.total, "$25.00");
});

test("asks for a sign-in", async () => {
	assert.equal((await app({ method: "GET", path: "/orders/a" })).status, 401);
});
