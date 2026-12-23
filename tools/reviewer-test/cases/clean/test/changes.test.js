import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "../src/app.js";
import { outbox } from "../src/mailer.js";
import { set } from "../src/store.js";

const user = { id: "u3", email: "alan@example.com" };
const support = { id: "s1", email: "support@example.com", role: "support" };
const create = async () => (await app({ method: "POST", path: "/orders", user, body: { lines: [{ name: "Pen", price: 300, quantity: 1 }] } })).body;
const post = (path, body, as = user) => app({ method: "POST", path, user: as, body });

test("confirms a sent order once, and only for its owner", async () => {
	const order = await create();
	const path = `/orders/${order.id}/receipt`;
	assert.equal((await post(path)).status, 409);
	await set(`order:${order.id}`, { ...order, status: "sent" });
	assert.equal((await post(path, {}, { id: "other" })).status, 404);
	const answers = await Promise.all([post(path), post(path)]);
	assert.deepEqual(answers.map((a) => a.body.status), ["received", "received"]);
	assert.equal(outbox.sent.filter((mail) => mail.subject.includes(order.id)).length, 1);
});

test("adds notes, up to a limit", async () => {
	const { id } = await create();
	assert.equal((await post(`/orders/${id}/notes`, { text: "  " })).status, 400);
	const answers = await Promise.all(Array.from({ length: 21 }, (_, i) => post(`/orders/${id}/notes`, { text: `Note ${i}` })));
	assert.equal(answers.filter((a) => a.status === 200).length, 20);
	assert.equal(answers.filter((a) => a.status === 409).length, 1);
});

test("counts orders on every page by status", async () => {
	for (let i = 0; i < 150; i++) await set(`order:many-${i}`, { status: "sent" });
	assert.equal((await app({ method: "GET", path: "/stats", user })).status, 403);
	assert.ok((await app({ method: "GET", path: "/stats", user: support })).body.sent >= 150);
});
