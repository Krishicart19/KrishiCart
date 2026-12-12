// Money off a customer's first order. Must match FIRST_ORDER_COUPON in backend/src/services/order.service.ts,
// which checks the coupon again and takes the same amount off the order it creates.
export const FIRST_ORDER_COUPON = { code: 'WELCOME50', discount: 50, minItemsTotal: 199 };

// What the coupon takes off these items: nothing until they reach the minimum, and never more than they cost
export function firstOrderDiscountFor(itemsTotal: number): number {
  if (itemsTotal < FIRST_ORDER_COUPON.minItemsTotal) return 0;
  return Math.min(FIRST_ORDER_COUPON.discount, itemsTotal);
}
