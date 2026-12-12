import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth } from './AuthContext';

type CouponContextType = {
  // Whether the first-order coupon can be used: true or false once the server has said, null while unknown
  // (signed out, or still checking). Unknown still offers the coupon; the server has the final say at checkout
  eligible: boolean | null;
  // Whether the customer has applied it to this cart
  applied: boolean;
  // Extra money off for a referred customer's first order (0 if none), and Krishi credit they can spend; both come
  // off automatically
  referralBonus: number;
  creditBalance: number;
  setApplied: (applied: boolean) => void;
  // Asks the server again, e.g. after an order is placed
  refresh: () => void;
};

const CouponContext = createContext<CouponContextType | undefined>(undefined);

// The first-order coupon's state, plus the referral bonus and credit balance, shared by Home's offer strip, the cart
// and checkout
export function CouponProvider({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const [eligible, setEligible] = useState<boolean | null>(null);
  const [applied, setApplied] = useState(false);
  const [referralBonus, setReferralBonus] = useState(0);
  const [creditBalance, setCreditBalance] = useState(0);
  const [checkCount, setCheckCount] = useState(0);

  useEffect(() => {
    if (!user || !token) {
      setEligible(null);
      setReferralBonus(0);
      setCreditBalance(0);
      return;
    }
    let cancelled = false;
    api.getFirstOrderCoupon(token)
      .then((result) => {
        if (cancelled) return;
        setEligible(result.eligible);
        setReferralBonus(result.referralBonus ?? 0);
        setCreditBalance(result.creditBalance ?? 0);
      })
      .catch((error) => { if (!cancelled) { console.error('Failed to check first-order coupon:', error); setEligible(null); } });
    return () => { cancelled = true; };
  }, [user, token, checkCount]);

  // A customer who turns out not to be eligible can't keep it applied
  useEffect(() => {
    if (eligible === false) setApplied(false);
  }, [eligible]);

  const refresh = useCallback(() => setCheckCount((count) => count + 1), []);

  const value = useMemo(() => ({ eligible, applied, setApplied, referralBonus, creditBalance, refresh }), [eligible, applied, referralBonus, creditBalance, refresh]);
  return <CouponContext.Provider value={value}>{children}</CouponContext.Provider>;
}

export function useCoupon() {
  const context = useContext(CouponContext);
  if (!context) throw new Error('useCoupon must be used within CouponProvider');
  return context;
}
