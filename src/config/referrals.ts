// Refer a friend. Must match REFERRAL in backend/src/services/referral.service.ts, which applies the same rules
// to the order it creates:
// - A referred friend gets `friendBonus` off their first order (on top of WELCOME50), on items worth `minItemsTotal`+
// - Once that friend's first order is delivered, the referrer gets `referrerReward` of Krishi credit
// - Credit comes off orders automatically, covering at most `creditMaxShare` of an order
export const REFERRAL = { friendBonus: 20, referrerReward: 20, minItemsTotal: 199, creditMaxShare: 0.5 };

// The minimum is checked against the items' total before any coupon, as on the server
export function referralBonusFor(itemsTotal: number, couponDiscount: number, bonusAvailable: number): number {
  if (bonusAvailable <= 0 || itemsTotal < REFERRAL.minItemsTotal) return 0;
  return Math.min(bonusAvailable, itemsTotal - couponDiscount);
}

// How much of the customer's credit goes on an order that would otherwise cost `amount`
export function creditUsableFor(balance: number, amount: number): number {
  return Math.max(0, Math.min(balance, Math.floor(amount * REFERRAL.creditMaxShare)));
}

// What a customer sends to a friend, ready for WhatsApp or SMS
export function referralShareMessage(code: string): string {
  return `Join me on KrishiCart for building & home supplies delivered to your door! Sign up with my code ${code} and get ₹${50 + REFERRAL.friendBonus} off your first order (on orders of ₹${REFERRAL.minItemsTotal}+).`;
}
