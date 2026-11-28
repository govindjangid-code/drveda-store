export const MERCHANT_UPI_ID = "BHARATPE2B0M0T8P6H33600@unitype";

export function buildUpiPaymentLink(amount: number) {
  const params = new URLSearchParams({
    pa: MERCHANT_UPI_ID,
    am: amount.toFixed(2),
    cu: "INR",
  });

  return `upi://pay?${params.toString()}`;
}
