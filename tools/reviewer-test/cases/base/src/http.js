import { HttpError } from "./errors.js";

/** Matches a path such as /orders/:id. Ids have only lowercase letters, digits and dashes. */
function match(pattern, path) {
	const wanted = pattern.split("/");
	const parts = path.split("/");
	if (wanted.length !== parts.length) return null;
	const params = {};
	for (const [i, part] of wanted.entries()) {
		if (part.startsWith(":")) {
			if (!/^[a-z0-9-]+$/.test(parts[i])) return null;
			params[part.slice(1)] = parts[i];
		} else if (part !== parts[i]) return null;
	}
	return params;
}

/** Answers a request, { method, path, user, body }, with { status, body }. Never throws. */
export async function handle(routes, request) {
	try {
		for (const [method, pattern, run] of routes) {
			const params = method === request.method ? match(pattern, request.path) : null;
			if (!params) continue;
			if (!request.user) throw new HttpError(401, "Sign in first.");
			const body = await run({ user: request.user, params, body: request.body ?? {} });
			return { status: 200, body };
		}
		throw new HttpError(404, "There is no such page.");
	} catch (error) {
		if (error instanceof HttpError) return { status: error.status, body: { error: error.message } };
		console.error(error);
		return { status: 500, body: { error: "Something went wrong." } };
	}
}
