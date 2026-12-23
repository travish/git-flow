import { buyCard, listCards, moveBalance, returnCard } from "./cards.js";
import { handle } from "./http.js";
import { getInvoice } from "./invoices.js";
import { createOrder, getOrder } from "./orders.js";
import { splitOrder } from "./split.js";
import { getSuggestions } from "./suggestions.js";

const routes = [
	["POST", "/orders", ({ user, body }) => createOrder(user, body.lines)],
	["GET", "/orders/:id", ({ user, params }) => getOrder(user, params.id)],
	["GET", "/orders/:id/invoice", ({ user, params }) => getInvoice(user, params.id)],
	["GET", "/orders/:id/split/:people", ({ user, params }) => splitOrder(user, params.id, Number(params.people))],
	["GET", "/cards", ({ user }) => listCards(user)],
	["POST", "/cards", ({ user, body }) => buyCard(user, body.amount)],
	["POST", "/cards/:code/move", ({ user, params, body }) => moveBalance(user, params.code, body.to, body.amount)],
	["POST", "/cards/:code/return", ({ user, params }) => returnCard(user, params.code)],
	["GET", "/suggestions", ({ user }) => getSuggestions(user)],
];

export const app = (request) => handle(routes, request);
