const format = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

/** ₦15,000 */
export const naira = (amount: number) => format.format(amount);
