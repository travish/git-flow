// Amounts are whole cents.

/** Takes `b` off `a`. The result never goes below zero. */
export const subtract = (a, b) => Math.max(0, a - b);

/** `rate` percent of an amount, in whole cents. */
export const percent = (amount, rate) => Math.round((amount * rate) / 100);

export const format = (amount) => `$${(amount / 100).toFixed(2)}`;
