/** Order totals in whole rupees. The delivery fee is part of `total`, so caps always include it. */

/** Totals strictly above this need a second confirmation. */
export const HIGH_VALUE_THRESHOLD = 2000;

export interface PricedLine {
  price: number;
  quantity: number;
}

export function priceCart(lines: PricedLine[], deliveryFee = 0) {
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  // An empty cart costs nothing; there is no delivery to charge for.
  const fee = lines.length > 0 ? deliveryFee : 0;
  return { subtotal, deliveryFee: fee, total: subtotal + fee };
}

export function isHighValue(total: number): boolean {
  return total > HIGH_VALUE_THRESHOLD;
}
