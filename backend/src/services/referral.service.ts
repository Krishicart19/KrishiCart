import { randomInt } from 'crypto';
import { EntityManager } from 'typeorm';
import { AppDataSource } from '../config/database';
import { User } from '../entities/User';
import { Order } from '../entities/Order';

// Refer a friend. Must match the app's src/config/referrals.ts, which shows the same amounts.
// - The friend gets `friendBonus` off their first order (on top of WELCOME50), on items worth at least `minItemsTotal`
// - Once that friend's first order is delivered, the referrer gets `referrerReward` of Krishi credit
// - Credit comes off the customer's next orders automatically, covering at most `creditMaxShare` of an order
export const REFERRAL = { friendBonus: 20, referrerReward: 20, minItemsTotal: 199, creditMaxShare: 0.5 };

// No 0/O or 1/I, so a code read out over the phone can't be mistaken
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// A referral code the customer typed that matches nobody; shown to them as-is
export class ReferralCodeError extends Error {}

const userRepository = () => AppDataSource.getRepository(User);

export const ReferralService = {
  async generateCode(): Promise<string> {
    for (;;) {
      const code = 'KC' + Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      if (!(await userRepository().exists({ where: { referralCode: code } }))) return code;
    }
  },

  // The referrer's user id for a code typed at sign-up
  async referrerIdFor(code: string): Promise<string> {
    const referrer = await userRepository().findOne({ where: { referralCode: code.trim().toUpperCase() } });
    if (!referrer) throw new ReferralCodeError('That referral code was not found');
    return referrer.id;
  },

  // How much credit can go on an order that would otherwise cost `amount`
  creditUsableFor(balance: number, amount: number): number {
    return Math.max(0, Math.min(balance, Math.floor(amount * REFERRAL.creditMaxShare)));
  },

  // Called when an order becomes delivered: rewards the customer's referrer once, for their first delivered order.
  // The conditional update makes it safe even if two deliveries are marked at the same moment
  async rewardReferrerIfDue(manager: EntityManager, order: Order): Promise<void> {
    const customer = await manager.findOne(User, { where: { id: order.userId } });
    if (!customer?.referredBy || customer.referralRewarded) return;

    const claimed = await manager.createQueryBuilder()
      .update(User)
      .set({ referralRewarded: true })
      .where('id = :id AND referral_rewarded = false', { id: customer.id })
      .execute();
    if (!claimed.affected) return;

    await manager.increment(User, { id: customer.referredBy }, 'creditBalance', REFERRAL.referrerReward);
  },

  // Called when an order is cancelled: the credit it used goes back, only ever once per order
  async refundCreditIfDue(manager: EntityManager, order: Order): Promise<void> {
    const creditUsed = Number(order.creditUsed);
    if (creditUsed <= 0 || order.creditRefunded) return;
    order.creditRefunded = true;
    await manager.increment(User, { id: order.userId }, 'creditBalance', creditUsed);
  },

  // What Profile's "Refer a friend" card shows
  async summary(userId: string) {
    const user = await userRepository().findOne({ where: { id: userId } });
    if (!user) return null;
    if (!user.referralCode) {
      user.referralCode = await this.generateCode();
      await userRepository().save(user);
    }
    const [friendsJoined, friendsRewarded] = await Promise.all([
      userRepository().count({ where: { referredBy: user.id } }),
      userRepository().count({ where: { referredBy: user.id, referralRewarded: true } }),
    ]);
    return {
      code: user.referralCode,
      creditBalance: Number(user.creditBalance),
      friendsJoined,
      friendsRewarded,
      ...REFERRAL,
    };
  },
};
