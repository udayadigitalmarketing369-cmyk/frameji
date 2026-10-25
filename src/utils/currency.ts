/**
 * Centralized currency formatting utility driven by .env (NEXT_PUBLIC_CURRENCY_SYMBOL)
 */
export const CURRENCY_SYMBOL: string =
  process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || "₹";

export function formatPrice(
  amount: number | string | undefined | null,
  symbol: string = CURRENCY_SYMBOL
): string {
  const num = typeof amount === "number" ? amount : parseFloat(String(amount || 0));
  const validNum = isNaN(num) ? 0 : num;
  return `${symbol}${validNum.toFixed(2)}`;
}
