import { randomInt } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { IsNull, MoreThan } from 'typeorm';
import { AppDataSource } from '../config/database';
import { env } from '../config/env';
import { User } from '../entities/User';
import { PasswordReset } from '../entities/PasswordReset';
import { SmsService } from './sms.service';
import { ReferralService } from './referral.service';
import { LoginCodeService } from './loginCode.service';

const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;

// What the customer can fix (shown as-is): a wrong or expired code
export class PasswordResetError extends Error {}

// OTP_REQUIRED=false in backend/.env turns the SMS codes at sign-up and sign-in off, for the time without a real SMS provider
export const otpRequired = () => process.env.OTP_REQUIRED !== 'false';

const JWT_SECRET = env.jwtSecret;
const JWT_EXPIRES_IN = '7d';

const userRepository = () => AppDataSource.getRepository(User);

// tv is the account's token version at signing time; the token stops working once that version is bumped
const signToken = (user: User): string =>
  jwt.sign({ userId: user.id, email: user.email, tv: user.tokenVersion ?? 0 }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

export interface SignUpData {
  fullName: string;
  email: string;
  mobileNumber: string;
  password: string;
  pinCode: string;
  address: string;
}

export interface SignInData {
  mobileNumber: string;
  password: string;
}

export interface AuthResponse {
  user: Partial<User>;
  token: string;
}

// A mobile number is proven by an SMS code, so it can't simply be edited
export interface ProfileUpdateData extends Partial<Omit<SignUpData, 'mobileNumber'>> {
  currentPassword?: string;
}

// A request the customer can fix (shown to them as-is), as opposed to a server failure
export class ProfileUpdateError extends Error {}

export const AuthService = {
  // Without an SMS code everything is checked and a code is sent (null); the same call with that code creates the account.
  // `referralCode` is a friend's code typed at sign-up; an unknown code refuses the sign-up so the customer can fix it
  async signUp(data: SignUpData, referralCode?: string, code?: string): Promise<AuthResponse | null> {
    const repo = userRepository();

    const existingUser = await repo.findOne({ where: { email: data.email } });
    if (existingUser) {
      throw new Error('Email already registered');
    }

    if (await repo.findOne({ where: { mobileNumber: data.mobileNumber } })) {
      throw new Error('Mobile number already registered');
    }

    const referredBy = referralCode ? await ReferralService.referrerIdFor(referralCode) : null;

    if (otpRequired()) {
      if (!code) {
        await LoginCodeService.send(data.mobileNumber, 'signup');
        return null;
      }
      await LoginCodeService.use(data.mobileNumber, 'signup', code);
    }

    const user = repo.create({ ...data, referredBy, referralCode: await ReferralService.generateCode() });
    await repo.save(user);

    const token = signToken(user);

    return { user: user.toJSON(), token };
  },

  // The right password without an SMS code sends one (null); both together sign the customer in
  async signIn(data: SignInData, code?: string): Promise<AuthResponse | null> {
    const repo = userRepository();

    const user = await repo.findOne({ where: { mobileNumber: data.mobileNumber } });
    if (!user) {
      throw new Error('Invalid mobile number or password');
    }

    const isValidPassword = await user.comparePassword(data.password);
    if (!isValidPassword) {
      throw new Error('Invalid mobile number or password');
    }

    if (otpRequired()) {
      if (!code) {
        await LoginCodeService.send(user.mobileNumber, 'signin');
        return null;
      }
      await LoginCodeService.use(user.mobileNumber, 'signin', code);
    }

    const token = signToken(user);

    return { user: user.toJSON(), token };
  },

  async getProfile(userId: string): Promise<Partial<User> | null> {
    const repo = userRepository();
    const user = await repo.findOne({ where: { id: userId } });
    return user ? user.toJSON() : null;
  },

  // After a password change every older token is revoked, and the caller gets a fresh token so this device stays signed in
  async updateProfile(userId: string, data: ProfileUpdateData): Promise<{ user: Partial<User>; token?: string } | null> {
    const repo = userRepository();

    const user = await repo.findOne({ where: { id: userId } });
    if (!user) return null;

    // A token alone is not enough to change the password, so a stolen token cannot lock the owner out
    if (data.password) {
      if (!data.currentPassword || !(await user.comparePassword(data.currentPassword))) {
        throw new ProfileUpdateError('Current password is incorrect');
      }
    }

    if (data.fullName) user.fullName = data.fullName;
    if (data.pinCode) user.pinCode = data.pinCode;
    if (data.address) user.address = data.address;
    if (data.password) {
      user.password = data.password;
      user.tokenVersion += 1;
    }

    await repo.save(user);
    return { user: user.toJSON(), token: data.password ? signToken(user) : undefined };
  },

  // Texts a 6-digit code to the account's mobile number. Says nothing about whether the number is registered,
  // so the caller must answer the same either way
  async requestPasswordReset(mobileNumber: string): Promise<void> {
    const user = await userRepository().findOne({ where: { mobileNumber }, select: { id: true, mobileNumber: true } });
    if (!user) return;

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const resets = AppDataSource.getRepository(PasswordReset);
    // Only the newest code works: requesting another one retires the earlier ones
    await resets.update({ userId: user.id, usedAt: IsNull() }, { usedAt: new Date() });
    await resets.save(resets.create({
      userId: user.id,
      codeHash: await bcrypt.hash(code, 10),
      expiresAt: new Date(Date.now() + RESET_CODE_TTL_MS),
    }));
    await SmsService.sendResetCode(user.mobileNumber, code);
  },

  // Checks the code and sets the new password. Every existing token is revoked, so all devices must sign in again
  async resetPassword(mobileNumber: string, code: string, newPassword: string): Promise<void> {
    const invalid = new PasswordResetError('That code is wrong or has expired. Request a new one.');
    const repo = userRepository();
    const user = await repo.findOne({ where: { mobileNumber } });
    if (!user) throw invalid;

    const resets = AppDataSource.getRepository(PasswordReset);
    const reset = await resets.findOne({
      where: { userId: user.id, expiresAt: MoreThan(new Date()) },
      order: { createdAt: 'DESC' },
    });
    if (!reset || reset.usedAt || reset.attempts >= RESET_MAX_ATTEMPTS) throw invalid;

    if (!(await bcrypt.compare(code, reset.codeHash))) {
      await resets.increment({ id: reset.id }, 'attempts', 1);
      throw invalid;
    }

    reset.usedAt = new Date();
    await resets.save(reset);
    user.password = newPassword;
    user.tokenVersion += 1;
    await repo.save(user);
  },

  // Signs the customer out on every device, e.g. after losing a phone
  async signOutEverywhere(userId: string): Promise<void> {
    await userRepository().increment({ id: userId }, 'tokenVersion', 1);
  },

  async verifyToken(token: string): Promise<{ userId: string; email: string } | null> {
    let decoded: { userId?: string; email: string; tv?: number };
    try {
      decoded = jwt.verify(token, JWT_SECRET) as typeof decoded;
    } catch {
      return null;
    }
    // Only a customer token carries userId
    if (!decoded.userId) return null;

    // The account must still exist and the token must not have been revoked
    const user = await userRepository().findOne({ where: { id: decoded.userId }, select: { id: true, tokenVersion: true } });
    if (!user || user.tokenVersion !== (decoded.tv ?? 0)) return null;

    return { userId: decoded.userId, email: decoded.email };
  },
};
