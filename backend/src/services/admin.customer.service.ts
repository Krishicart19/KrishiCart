import { randomInt } from 'crypto';
import { IsNull } from 'typeorm';
import { AppDataSource } from '../config/database';
import { Order } from '../entities/Order';
import { PasswordReset } from '../entities/PasswordReset';
import { User } from '../entities/User';

// Read out over the phone, so lower case only and no look-alikes (0/o, 1/l/i)
const PASSWORD_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
const PASSWORD_LENGTH = 10;

const generatePassword = () => Array.from({ length: PASSWORD_LENGTH }, () => PASSWORD_CHARS[randomInt(PASSWORD_CHARS.length)]).join('');

export const AdminCustomerService = {
  // Enough to check on a call that the person really owns the account
  async findByMobile(mobileNumber: string) {
    const user = await AppDataSource.getRepository(User).findOne({ where: { mobileNumber } });
    if (!user) return null;
    const [orders, orderCount] = await AppDataSource.getRepository(Order).findAndCount({
      where: { userId: user.id },
      order: { createdAt: 'DESC' },
      take: 1,
    });
    const last = orders[0];
    return {
      id: user.id,
      fullName: user.fullName,
      mobileNumber: user.mobileNumber,
      address: user.address,
      pinCode: user.pinCode,
      createdAt: user.createdAt,
      orderCount,
      lastOrder: last ? { id: last.id, totalAmount: Number(last.totalAmount), createdAt: last.createdAt } : null,
    };
  },

  // For customers who forgot their password: sets a random one and returns it once (only its hash is stored). Every
  // device is signed out, and SMS reset codes still waiting stop working
  async resetPassword(userId: string): Promise<string | null> {
    return AppDataSource.transaction(async (manager) => {
      const user = await manager.findOne(User, { where: { id: userId } });
      if (!user) return null;
      const password = generatePassword();
      user.password = password;
      user.tokenVersion += 1;
      await manager.save(user);
      await manager.update(PasswordReset, { userId, usedAt: IsNull() }, { usedAt: new Date() });
      return password;
    });
  },
};
