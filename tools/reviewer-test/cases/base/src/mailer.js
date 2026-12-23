export const outbox = { sent: [], down: false };

async function deliver(message) {
	if (outbox.down) throw new Error("The mail server is down.");
	outbox.sent.push(message);
}

/** Sends a mail. Returns false when that fails, after logging it: mail is never a reason to fail a request. */
export async function sendMail(to, subject) {
	try {
		await deliver({ to, subject });
		return true;
	} catch (error) {
		console.error(`No mail to ${to}: ${error.message}`);
		return false;
	}
}
