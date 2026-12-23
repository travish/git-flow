/** An error whose message may be shown to the client. */
export class HttpError extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
}
