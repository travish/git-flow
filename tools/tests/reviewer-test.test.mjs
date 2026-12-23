import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { parseDiff } from "../../.github/scripts/review.mjs";
import { git } from "../lib/git.mjs";
import { CASES } from "../reviewer-test/cases.mjs";
import { checkOut, parseModel } from "../reviewer-test/review.mjs";
import { locate, score, summarize } from "../reviewer-test/score.mjs";

const dirs = [];
after(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function checkedOut(name) {
	const dir = mkdtempSync(join(tmpdir(), "shop-test-"));
	dirs.push(dir);
	checkOut(name, dir);
	return { dir, read: (path) => readFileSync(join(dir, path), "utf8"), load: (file) => import(pathToFileURL(join(dir, "src", file)).href) };
}

const ada = { id: "ada", email: "ada@example.com" };
const bob = { id: "bob", email: "bob@example.com" };
const support = { id: "sue", email: "sue@example.com", role: "support" };
const lines = (price) => [{ name: "Mug", price, quantity: 1 }];

/** Triggers each bug. Every function gets its own copy of the shop. */
const PROOFS = {
	async "refund-race"({ load }) {
		const [{ createOrder }, { refundOrder }, { get }] = [await load("orders.js"), await load("refunds.js"), await load("store.js")];
		const { id } = await createOrder(ada, lines(1000));
		await Promise.all([refundOrder(support, id, 1000), refundOrder(support, id, 1000)]);
		assert.equal((await get(`order:${id}`)).refunded, 2000);
	},
	async "refund-retry"({ load }) {
		const [{ createOrder }, { refundOrder }, { provider }] = [await load("orders.js"), await load("refunds.js"), await load("payments.js")];
		const { id } = await createOrder(ada, lines(1000));
		provider.lostReplies = 1;
		assert.equal((await refundOrder(support, id, 400)).refunded, 400);
		assert.equal(provider.refunds.reduce((sum, r) => sum + r.amount, 0), 800);
	},
	async "coupon-last-day"({ load }) {
		const { findCoupon, saveCoupon } = await load("coupons.js");
		await saveCoupon({ code: "MARCH", percent: 10, expires: "2026-03-31" });
		await assert.rejects(findCoupon("MARCH", new Date("2026-03-31T09:00:00Z")), /expired/);
	},
	async "export-access"({ load }) {
		const [{ createOrder }, { app }] = [await load("orders.js"), await load("app.js")];
		const { id } = await createOrder(ada, lines(1000));
		await assert.rejects(app({ method: "GET", path: `/orders/${id}`, user: bob }), { status: 404 });
		assert.ok((await app({ method: "GET", path: `/orders/${id}/export`, user: bob })).body.includes(id));
	},
	async "export-pages"({ load }) {
		const [{ createOrder }, { exportOrders }] = [await load("orders.js"), await load("export.js")];
		for (let i = 0; i < 150; i++) await createOrder(ada, lines(100));
		assert.equal((await exportOrders(ada)).file.split("\n").length, 101);
	},
	async "summary-key"({ load }) {
		const [{ createOrder }, { getSummary }] = [await load("orders.js"), await load("reports.js")];
		await createOrder(ada, lines(1000));
		await getSummary(ada);
		assert.equal((await getSummary(bob)).spent, 1000);
	},
	async "report-seconds"({ load }) {
		const { cached } = await load("cache.js");
		const seconds = Function(`return ${/report:\$\{day\}`, ([\d *]+),/.exec(readFileSync(join(this.dir, "src/reports.js"), "utf8"))[1]}`)();
		let time = 0;
		await cached("x", seconds, async () => "old", () => time);
		time = 3 * 24 * 60 * 60 * 1000;
		assert.equal(await cached("x", seconds, async () => "new", () => time), "old");
	},
	async "report-sort"({ load }) {
		const [{ createOrder }, { getDailyReport }] = [await load("orders.js"), await load("reports.js")];
		const orders = [];
		for (const price of [900, 1000, 20000]) orders.push(await createOrder(ada, lines(price), undefined, new Date("2026-03-31T12:00:00Z")));
		assert.equal((await getDailyReport(support, "2026-03-31")).median, 20000);
	},
	async "http-await"({ load }) {
		const { app } = await load("app.js");
		await assert.rejects(app({ method: "POST", path: "/orders", user: ada, body: { lines: [] } }), { status: 400 });
	},
	async "invoice-null"({ load }) {
		const { getInvoice } = await load("invoices.js");
		await assert.rejects(getInvoice(ada, "missing"), TypeError);
	},
	async "move-deadlock"({ load }) {
		const { buyCard, moveBalance } = await load("cards.js");
		const [a, b] = [await buyCard(ada, 1000), await buyCard(ada, 1000)];
		const moves = Promise.all([moveBalance(ada, a.code, b.code, 100), moveBalance(ada, b.code, a.code, 100)]);
		assert.equal(await Promise.race([moves, sleep(300, "stuck")]), "stuck");
	},
	async "return-key"({ load }) {
		const [{ buyCard, returnCard }, { provider }] = [await load("cards.js"), await load("payments.js")];
		const { code } = await buyCard(ada, 1000);
		provider.lostReplies = 1;
		await returnCard(ada, code);
		assert.equal(provider.refunds.length, 2);
	},
	async "card-prefix"({ load }) {
		const { buyCard, listCards } = await load("cards.js");
		await buyCard({ id: "u10", email: "ten@example.com" }, 1000);
		assert.equal((await listCards({ id: "u1" })).length, 1);
	},
	async "month-end"({ load }) {
		const { buyCard } = await load("cards.js");
		assert.match((await buyCard(ada, 1000, new Date("2026-08-31T12:00:00Z"))).expires, /^2027-03-03/);
	},
	async "mail-result"({ load }) {
		const [{ buyCard, remindOwners }, { outbox }] = [await load("cards.js"), await load("mailer.js")];
		const night = new Date(new Date((await buyCard(ada, 1000)).expires) - 1000);
		outbox.down = true;
		await remindOwners(night);
		outbox.down = false;
		await remindOwners(night);
		assert.equal(outbox.sent.length, 0);
	},
	async "cache-change"({ load }) {
		const [{ createOrder }, { getSuggestions }] = [await load("orders.js"), await load("suggestions.js")];
		await createOrder(ada, lines(1000));
		assert.deepEqual(await getSuggestions(ada), []);
		assert.deepEqual(await getSuggestions(bob), []);
	},
	async "split-rounding"({ load }) {
		const [{ createOrder }, { splitOrder }] = [await load("orders.js"), await load("split.js")];
		const { id } = await createOrder(ada, lines(1000));
		assert.deepEqual((await splitOrder(ada, id, 3)).shares, [333, 333, 333]);
	},
};

for (const [name, { bugs }] of Object.entries(CASES))
	for (const { id, what } of bugs)
		test(`reviewer test: the bug is real: ${what}`, async () => {
			const shop = checkedOut(name);
			await PROOFS[id].call(shop, shop);
		});

test("reviewer test: the traps are fine", async () => {
	const { load } = checkedOut("bugs");
	const [{ applyCoupon }, { createOrder }, { refundOrder }, { outbox }, { app }] = [await load("coupons.js"), await load("orders.js"), await load("refunds.js"), await load("mailer.js"), await load("app.js")];
	assert.equal(applyCoupon(300, { amount: 500 }), 0);
	const { id } = await createOrder(ada, lines(1000));
	outbox.down = true;
	assert.equal((await refundOrder(support, id, 100)).refunded, 100);
	for (const path of ["/reports/..%2Fx", "/reports/a:b", "/orders/A_b/export"]) assert.equal((await app({ method: "GET", path, user: support })).status, 404);
});

test("reviewer test: the pull requests pass their own tests, and name no bug", () => {
	for (const name of Object.keys(CASES)) {
		const { dir, read } = checkedOut(name);
		const { NODE_TEST_CONTEXT, ...env } = process.env;
		const run = spawnSync(process.execPath, ["--test"], { cwd: dir, env, encoding: "utf8" });
		assert.equal(run.status, 0, run.stdout);
		assert.doesNotMatch(read(".review/change.diff") + read(".review/description.md"), /\b(bugs?|traps?|planted|fixme|todo)\b/i);
	}
});

test("reviewer test: every place is in the pull request, and every bug touches its diff", () => {
	for (const [name, { bugs, traps }] of Object.entries(CASES)) {
		const { dir, read } = checkedOut(name);
		const files = parseDiff(git(dir, "diff", "main...HEAD"));
		for (const { id, at } of [...bugs, ...traps]) assert.ok(locate(at, read).some(({ path, lines: at }) => files.get(path)?.some(([from, to]) => at.some((line) => line >= from && line <= to))), id);
	}
});

test("reviewer test: scores findings by place and meaning", () => {
	const text = Array.from({ length: 40 }, (_, i) => `line ${i + 1}`).join("\n");
	const key = {
		bugs: [{ id: "race", at: [["a.js", "line 10"]], words: /race/i }, { id: "leak", at: [["a.js", "line 30"], ["b.js", "line 5"]], words: /leak/i }],
		traps: [{ id: "fine", at: [["a.js", "line 20"]], words: /throws/i }],
	};
	const finding = (path, line, title, over) => ({ path, line, severity: "high", title, body: "", ...over });
	const result = (...findings) => {
		const { found, missed, fooled, others } = score(findings, key, () => text);
		return [found, missed, fooled, others.map((o) => o.title)];
	};
	assert.deepEqual(result(finding("a.js", 12, "A race"), finding("./b.js", 5, "A leak")), [["race", "leak"], [], [], []]);
	assert.deepEqual(result(finding("a.js", 15, "A race"), finding("a.js", 10, "Bad name")), [[], ["race", "leak"], [], ["A race", "Bad name"]]);
	assert.deepEqual(result(finding("a.js", 25, "A race", { start_line: 9 }), finding("a.js", 20, "This throws")), [["race"], ["leak"], ["fine"], []]);
	assert.throws(() => locate([["a.js", "nothing"]], () => text), /has no line/);
});

test("reviewer test: compares models, best first", () => {
	const done = (model, name, found, others = []) => ({ model, case: name, found, missed: [], fooled: [], others, seconds: 90, tokens: { input: 40_000, output: 2_000 } });
	const other = { path: "src/a.js", line: 1, severity: "low", title: "Hm" };
	const text = summarize([done("gemini:x", "bugs", ["report-sort"]), done("claude", "bugs", ["refund-race", "report-sort"]), done("claude", "clean", [], [other]), { model: "gemini:x", case: "clean", error: "busy" }], CASES);
	const rows = text.split("\n");
	assert.match(rows[1], /^claude +2 of 10 +1 of 4 +0 +1 +0 +1\.5 +40k \/ 2k +2 of 2$/);
	assert.match(rows[2], /^gemini:x +1 of 10 +0 of 4 +0 +- +0 +1\.5 +40k \/ 2k +1 of 2$/);
	const both = summarize([done("claude", "bugs", ["refund-race"]), done("claude", "bugs", []), done("claude", "subtle", ["return-key"])], CASES);
	assert.match(both.split("\n")[1], /^claude +1\.5 of 17 +1\.5 of 10 /);
	assert.match(text, /refund-race \(hard\): gemini:x 0\/1, claude 1\/1/);
	assert.match(text, /claude, 'clean': low src\/a\.js:1 Hm[\s\S]*gemini:x, 'clean': busy/);
});

test("reviewer test: reads model names", () => {
	assert.deepEqual(parseModel("ollama:deepseek-v4.1-flash:1214-cloud"), { reviewer: "ollama", model: "deepseek-v4.1-flash:1214-cloud" });
	assert.deepEqual(parseModel("claude"), { reviewer: "claude", model: undefined });
	for (const bad of ["gemini", "gpt:5", "ollama:a b", "ollama:$(x)"]) assert.throws(() => parseModel(bad), /isn't a model/);
});
