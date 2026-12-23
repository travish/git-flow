/** Calls `run` until it succeeds, up to `attempts` times. Throws the last error. */
export async function retry(run, attempts = 3) {
	for (let attempt = 1; ; attempt++) {
		try {
			return await run();
		} catch (error) {
			if (attempt >= attempts) throw error;
		}
	}
}
