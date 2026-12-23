import { HttpError } from "./errors.js";
import { exportOrder, exportOrders } from "./export.js";
import { handle } from "./http.js";
import { getInvoice } from "./invoices.js";
import { createOrder, getOrder } from "./orders.js";
import { refundOrder } from "./refunds.js";
import { getDailyReport, getSummary } from "./reports.js";

async function showOrder({ user, params }) {
	const order = await getOrder(user, params.id);
	if (!order) throw new HttpError(404, "There is no such order.");
	return order;
}

const routes = [
	["POST", "/orders", ({ user, body }) => createOrder(user, body.lines, body.coupon)],
	["GET", "/orders/:id", showOrder],
	["GET", "/orders/:id/invoice", ({ user, params }) => getInvoice(user, params.id)],
	["GET", "/orders/:id/export", ({ params }) => exportOrder(params.id)],
	["POST", "/orders/:id/refunds", ({ user, params, body }) => refundOrder(user, params.id, body.amount)],
	["GET", "/export", ({ user }) => exportOrders(user)],
	["GET", "/summary", ({ user }) => getSummary(user)],
	["GET", "/reports/:day", ({ user, params }) => getDailyReport(user, params.day)],
];

export const app = (request) => handle(routes, request);
