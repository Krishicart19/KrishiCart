import { randomInt } from 'crypto';
import bcrypt from 'bcryptjs';
import { IsNull, LessThan, MoreThan } from 'typeorm';
import { AppDataSource } from '../config/database';
import { LoginCode, LoginCodePurpose } from '../entities/LoginCode';
import { SmsService } from './sms.service';

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

// What the customer can fix (shown as-is): a wrong or expired code
export class LoginCodeError extends Error {}
// The SMS could not be sent, which is ours to fix
export class LoginCodeSendError extends Error {}

const codes = () => AppDataSource.getRepository(LoginCode);

export const LoginCodeService = {
  // Texts a new 6-digit code to the number. Only the newest code works: asking for another one retires the earlier ones
  async send(mobileNumber: string, purpose: LoginCodePurpose): Promise<void> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await codes().delete({ mobileNumber, expiresAt: LessThan(new Date()) });
    await codes().update({ mobileNumber, purpose, usedAt: IsNull() }, { usedAt: new Date() });
    await codes().save(codes().create({
      mobileNumber,
      purpose,
      codeHash: await bcrypt.hash(code, 10),
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    }));
    try {
      await SmsService.sendLoginCode(mobileNumber, code);
    } catch (error) {
      console.error('Sign-in SMS failed:', error instanceof Error ? error.message : error);
      throw new LoginCodeSendError('We could not send the code. Please try again in a few minutes.');
    }
  },

  // Accepts a code once; throws for a wrong, used, expired or guessed-at one
  async use(mobileNumber: string, purpose: LoginCodePurpose, code: string): Promise<void> {
    const invalid = new LoginCodeError('That code is wrong or has expired. Request a new one.');
    const latest = await codes().findOne({
      where: { mobileNumber, purpose, usedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      order: { id: 'DESC' },
    });
    if (!latest) throw invalid;

    // Each guess is counted before it is checked, so many at the same moment can't get past the limit
    const counted = await codes().update({ id: latest.id, attempts: LessThan(MAX_ATTEMPTS) }, { attempts: () => 'attempts + 1' });
    if (!counted.affected || !(await bcrypt.compare(code, latest.codeHash))) throw invalid;

    const used = await codes().update({ id: latest.id, usedAt: IsNull() }, { usedAt: new Date() });
    if (!used.affected) throw invalid;
  },
};
