import { addNote, confirmReceipt } from "./changes.js";
import { handle } from "./http.js";
import { getInvoice } from "./invoices.js";
import { createOrder, getOrder } from "./orders.js";
import { countByStatus } from "./stats.js";

const routes = [
	["POST", "/orders", ({ user, body }) => createOrder(user, body.lines)],
	["GET", "/orders/:id", ({ user, params }) => getOrder(user, params.id)],
	["GET", "/orders/:id/invoice", ({ user, params }) => getInvoice(user, params.id)],
	["POST", "/orders/:id/receipt", ({ user, params }) => confirmReceipt(user, params.id)],
	["POST", "/orders/:id/notes", ({ user, params, body }) => addNote(user, params.id, body.text)],
	["GET", "/stats", ({ user }) => countByStatus(user)],
];

export const app = (request) => handle(routes, request);
