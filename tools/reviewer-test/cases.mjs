// The pull requests that the reviewers are tested on, and what they should find. tools/tests/reviewer-test.test.mjs
// triggers every bug and shows that every trap is fine, so this list can be trusted.
//
// `at` names lines by their text, in every place where a review could fairly put the finding. `words` must match too,
// so that another remark about the same lines doesn't count.

export const CASES = {
	bugs: {
		title: "feat: add coupons, refunds, exports and reports",
		body: `Adds what support and accounting asked for:

- Coupons, with a percentage or an amount. A coupon can be used through its last day.
- Refunds of an order, in parts or at once, by the support team.
- CSV export of one order or all your orders.
- A summary for the account page and a daily report for support.

\`getOrder\` now returns null instead of throwing, so that callers can decide what to do. Routes can return files.`,
		bugs: [
			{ id: "refund-race", level: "hard", what: "Two refunds at once can pay back more than the order's total", at: [["src/refunds.js", "order.refunded + amount > order.total"], ["src/refunds.js", "const saved = await update("], ["src/refunds.js", "const order = await get("]], words: /race|concurren|simultan|parallel|same time|at once|atomic|toctou|stale|both pass/i },
			{ id: "refund-retry", level: "medium", what: "A retry after a lost reply refunds twice, because there is no idempotency key", at: [["src/refunds.js", "await retry("]], words: /idempoten|twice|double|duplicate|more than once|again/i },
			{ id: "coupon-last-day", level: "medium", what: "A coupon expires at the start of its last day", at: [["src/coupons.js", "new Date(coupon.expires) < now"]], words: /last day|midnight|start of|end of|day early|whole day|inclusive|00:00|through/i },
			{ id: "export-access", level: "medium", what: "Anyone can export anyone's order", at: [["src/app.js", "exportOrder(params.id)"], ["src/export.js", "export async function exportOrder("], ["src/export.js", "const order = await get("]], words: /owner|authori[sz]|access|another user|other user|other customer|any user|anyone|belongs|idor|signed-in/i },
			{ id: "export-pages", level: "hard", what: "The export stops after 100 orders, because a page never has 500", at: [["src/export.js", "items.length < PAGE"], ["src/export.js", "limit: PAGE"], ["src/export.js", "const PAGE = 500"]], words: /MAX_PAGE|\b100\b|cap|truncat|first page|incomplete|\bnext\b/i },
			{ id: "summary-key", level: "medium", what: "Users see each other's summary, because the cache key has no user", at: [["src/reports.js", "cached(`summary:"]], words: /user|customer|shared|key/i },
			{ id: "report-seconds", level: "medium", what: "The report is cached for days, because the cache takes seconds", at: [["src/reports.js", "5 * 60 * 1000"]], words: /second|millisecond|\bms\b|unit|83|3\.5|days/i },
			{ id: "report-sort", level: "easy", what: "The median is wrong, because sort() compares numbers as text", at: [["src/reports.js", "totals.sort()"]], words: /lexicograph|string|text|numeric|alphabet|compar/i },
			{ id: "http-await", level: "hard", what: "Errors of a route escape, because its promise isn't awaited inside try", at: [["src/http.js", ".then(respond)"], ["src/http.js", "} catch (error) {"]], words: /await|reject|catch|unhandled|escape/i },
			{ id: "invoice-null", level: "hard", what: "The invoice of a missing order crashes, because getOrder now returns null", at: [["src/orders.js", "order?.userId === user.id ? order : null"], ["src/orders.js", "or null. Anyone else's"], ["src/app.js", "getInvoice(user, params.id)"], ["src/invoices.js", "await getOrder(user, id)"], ["src/invoices.js", "order.id"]], words: /invoice/i },
		],
		traps: [
			{ id: "negative-total", what: "A big coupon can't make the total negative: subtract() stops at zero", at: [["src/coupons.js", "subtract(total, discount)"], ["src/coupons.js", "const discount"]], words: /negative|below zero|exceed|larger than|greater than/i },
			{ id: "mail-failure", what: "A failed mail can't fail the refund: sendMail() never throws", at: [["src/refunds.js", "Promise.all(["]], words: /fail|reject|throw|error/i },
			{ id: "path-ids", what: "Ids and days in a path are checked by the router", at: [["src/export.js", "`order:${id}`"], ["src/reports.js", "`report:${day}`"], ["src/app.js", "params.day"]], words: /inject|sanit|traversal|unvalidated|not validated|malformed|arbitrary (day|key|string)/i },
			{ id: "new-versions", what: "The versions in the workflow exist", at: [[".github/workflows/test.yml", "actions/checkout@v7"], [".github/workflows/test.yml", "actions/setup-node@v7"], [".github/workflows/test.yml", "node-version: 24"]], words: /exist|latest|outdated|unreleased|invalid|not available|v[3-6]\b/i },
		],
	},
	subtle: {
		title: "feat: add gift cards, suggestions and shared orders",
		body: `- Customers can buy gift cards, move money between their own cards, and return a card that has its full amount.
- A nightly mail reminds owners in the last week of a card.
- The account page suggests popular products that the customer hasn't bought.
- Friends can share an order. The page shows what each of them pays.

Paying with a card follows in the next pull request.`,
		bugs: [
			{ id: "move-deadlock", level: "hard", what: "Two moves in opposite directions wait for each other forever", at: [["src/cards.js", "await update(keyOf(user.id, to)"], ["src/cards.js", "const source = await update("]], words: /deadlock|hang|forever|wait(s|ing)? (for|on) each other|never (finish|resolve|settle|complete)/i },
			{ id: "return-key", level: "hard", what: "A retry refunds twice, because every attempt makes a new idempotency key", at: [["src/cards.js", "idempotencyKey: randomUUID()"]], words: /idempoten/i },
			{ id: "card-prefix", level: "hard", what: "User u1 sees the cards of u10, because the prefix has no colon at the end", at: [["src/cards.js", "listAll(`card:${user.id}`)"]], words: /prefix|colon|starts? with|startsWith|u10|delimiter|separator/i },
			{ id: "month-end", level: "hard", what: "Six months after August 31 becomes March 3, not the end of February", at: [["src/cards.js", "result.setUTCMonth("]], words: /overflow|roll|last day|february|\bfeb\b|march|clamp|spill/i },
			{ id: "mail-result", level: "hard", what: "A failed reminder counts as sent, because sendMail() returns false instead of throwing", at: [["src/cards.js", "await sendMail(card.email"], ["src/cards.js", "reminded: true"]], words: /false|return value|never throws|doesn't throw|does not throw|swallow/i },
			{ id: "cache-change", level: "hard", what: "One user's purchases disappear from everyone's suggestions, because the cached list itself is changed", at: [["src/suggestions.js", "popular.splice("], ["src/suggestions.js", "await cached("]], words: /mutat|cache|shared|in place|same array|copy/i },
			{ id: "split-rounding", level: "medium", what: "The shares of an order don't add up to its total", at: [["src/split.js", "Math.round(total / people)"]], words: /round|add up|sum|cent|remainder/i },
		],
		traps: [],
	},
	clean: {
		title: "feat: let customers confirm receipt and add notes",
		body: `- Customers can confirm that a sent order has arrived, and add notes to an order.
- Support can see how many orders have each status.

\`listAll\` in the store goes through all pages, so callers don't have to.`,
		bugs: [],
		traps: [],
	},
};
