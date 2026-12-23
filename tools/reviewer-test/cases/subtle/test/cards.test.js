import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "../src/app.js";
import { remindOwners } from "../src/cards.js";
import { outbox } from "../src/mailer.js";
import { provider } from "../src/payments.js";

const user = { id: "u4", email: "edsger@example.com" };
const get = async (path) => (await app({ method: "GET", path, user })).body;
const post = (path, body) => app({ method: "POST", path, user, body });
const buy = async (amount) => (await post("/cards", { amount })).body;

test("moves money between cards", async () => {
	const [a, b] = [await buy(1000), await buy(2000)];
	assert.equal((await post(`/cards/${a.code}/move`, { to: b.code, amount: 400 })).body.left, 600);
	assert.deepEqual((await get("/cards")).map((card) => card.balance).sort(), [2400, 600]);
	assert.equal((await post(`/cards/${a.code}/move`, { to: b.code, amount: 700 })).status, 409);
});

test("pays back a card once", async () => {
	const { code } = await buy(1500);
	assert.equal((await post(`/cards/${code}/return`)).status, 200);
	assert.equal((await post(`/cards/${code}/return`)).status, 409);
	assert.equal(provider.refunds.length, 1);
});

test("reminds owners once, in the last week", async () => {
	const { expires } = await buy(3300);
	const sent = () => outbox.sent.filter((mail) => mail.subject.includes("$33.00")).length;
	await remindOwners();
	assert.equal(sent(), 0);
	const later = new Date(new Date(expires) - 1000);
	await remindOwners(later);
	await remindOwners(later);
	assert.equal(sent(), 1);
});

test("shares an order", async () => {
	const { id } = (await post("/orders", { lines: [{ name: "Tent", price: 9000, quantity: 1 }] })).body;
	assert.deepEqual((await get(`/orders/${id}/split/3`)).shares, [3000, 3000, 3000]);
});

test("suggests what the user hasn't bought", async () => {
	await app({ method: "POST", path: "/orders", user: { id: "u5", email: "tony@example.com" }, body: { lines: [{ name: "Stove", price: 5000, quantity: 1 }] } });
	assert.deepEqual(await get("/suggestions"), ["Stove"]);
});
