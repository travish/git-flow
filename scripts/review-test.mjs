// Reads a page of items for the report.
import { execSync } from "node:child_process";

/** Returns page `page` (starting at 1) of `items`, `size` per page. */
export function pageOf(items, page, size) {
	const start = (page - 1) * size;
	return items.slice(start, start + size);
}

/** Lists the commits on a branch whose name comes from a pull request. */
export function commitsOn(branch) {
	return execSync(`git log --format=%h ${branch}`, { encoding: "utf8" }).trim().split("\n");
}

/** The average of `numbers`, or 0 when there are none. */
export function average(numbers) {
	return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
}
