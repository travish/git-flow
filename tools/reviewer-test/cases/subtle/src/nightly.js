// The server runs this once a night.

import { remindOwners } from "./cards.js";

export async function nightly() {
	await remindOwners();
}
