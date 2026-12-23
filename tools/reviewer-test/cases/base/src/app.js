import { handle } from "./http.js";
import { getInvoice } from "./invoices.js";
import { createOrder, getOrder } from "./orders.js";

const routes = [
	["POST", "/orders", ({ user, body }) => createOrder(user, body.lines)],
	["GET", "/orders/:id", ({ user, params }) => getOrder(user, params.id)],
	["GET", "/orders/:id/invoice", ({ user, params }) => getInvoice(user, params.id)],
];

export const app = (request) => handle(routes, request);
