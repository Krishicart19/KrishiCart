// Delivery charges and the delivery promise shown across the app.
// The fee rule must match backend/src/services/order.service.ts, which adds the same fee to the order total.

export const FREE_DELIVERY_THRESHOLD = 499;
export const DELIVERY_FEE = 40;

// Orders placed before this hour (24-hour clock, device time) are delivered the next day; later ones the day after
export const NEXT_DAY_CUTOFF_HOUR = 20;

// Free once the items (at selling price) reach the threshold; an empty cart has nothing to deliver
export function deliveryFeeFor(itemsTotal: number): number {
  if (itemsTotal <= 0) return 0;
  return itemsTotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
}

export type DeliveryPromise = {
  // "tomorrow" before the cutoff, otherwise the weekday and date, e.g. "Wed, 29 Oct"
  arrival: string;
  // Time left to make the next-day cutoff, e.g. "2h 15m"; null once it has passed
  timeLeft: string | null;
};

export function deliveryPromise(now: Date = new Date()): DeliveryPromise {
  const cutoff = new Date(now);
  cutoff.setHours(NEXT_DAY_CUTOFF_HOUR, 0, 0, 0);

  if (now < cutoff) {
    const minutesLeft = Math.ceil((cutoff.getTime() - now.getTime()) / 60000);
    const hours = Math.floor(minutesLeft / 60);
    const minutes = minutesLeft % 60;
    return { arrival: 'tomorrow', timeLeft: hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m` };
  }

  const arrival = new Date(now);
  arrival.setDate(arrival.getDate() + 2);
  return {
    arrival: arrival.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
    timeLeft: null,
  };
}
