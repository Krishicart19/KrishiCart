import { Request } from 'express';
import rateLimit from 'express-rate-limit';
import { otpRequired } from '../services/auth.service';

const FIFTEEN_MINUTES = 15 * 60 * 1000;
// The automated tests send many requests from one address in seconds; limits apply everywhere else
const skip = () => process.env.NODE_ENV === 'test';

// Caps password guessing on one account from anywhere: only failed attempts count, so a correct sign-in is never blocked
const failedAttemptsPerAccount = (field: string, label: string) =>
  rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 5,
    skipSuccessfulRequests: true,
    skip,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req: Request) => `${label}:${String(req.body?.[field] ?? '').trim().toLowerCase()}`,
    message: { error: 'Too many failed attempts. Please wait 15 minutes and try again.' },
  });

// Caps one IP address trying many different accounts
const attemptsPerIp = (limit: number, windowMs: number) =>
  rateLimit({
    windowMs,
    limit,
    skip,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a while and try again.' },
  });

// Caps the paid SMS codes that sign-in and sign-up send to one number. Only requests that really sent one count, so wrong
// passwords from someone else can't use up a customer's codes
const loginCodesPerNumber = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 4,
  skipFailedRequests: true,
  skip: (req: Request) => skip() || !otpRequired() || req.body?.code !== undefined,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req: Request) => `login-code:${String(req.body?.mobileNumber ?? '').trim()}`,
  message: { error: 'Too many code requests for this number. Please wait 15 minutes and try again.' },
});

// Signing in takes two requests: one for the code and one with it
export const customerSignInLimiter = [attemptsPerIp(60, FIFTEEN_MINUTES), failedAttemptsPerAccount('mobileNumber', 'customer'), loginCodesPerNumber];
export const adminLoginLimiter = [attemptsPerIp(20, FIFTEEN_MINUTES), failedAttemptsPerAccount('email', 'admin')];
export const signUpLimiter = [attemptsPerIp(30, 60 * 60 * 1000), loginCodesPerNumber];
// Each code request sends a paid SMS, so both one number and one IP address are capped
const codeRequestsPerNumber = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 3,
  skip,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req: Request) => `reset:${String(req.body?.mobileNumber ?? '').trim()}`,
  message: { error: 'Too many code requests for this number. Please wait 15 minutes and try again.' },
});
export const forgotPasswordLimiter = [attemptsPerIp(10, FIFTEEN_MINUTES), codeRequestsPerNumber];
// Each code also locks after a few wrong guesses; this caps guessing across many codes
export const resetPasswordLimiter = attemptsPerIp(20, FIFTEEN_MINUTES);
// Password changes go through profile update, so they get the same cap as sign-in guesses
export const profileUpdateLimiter = attemptsPerIp(20, FIFTEEN_MINUTES);
// Writing or editing reviews; generous for real customers, a wall for scripts
// NammaGadi bookings
export const tripBookingLimiter = attemptsPerIp(30, FIFTEEN_MINUTES);
// Place search and distance quotes call free map services that ask for light use; plenty for pinning a few places
export const mapLimiter = attemptsPerIp(60, FIFTEEN_MINUTES);

export const reviewLimiter = attemptsPerIp(30, FIFTEEN_MINUTES);
// Understanding speech is heavy work for the server. The app listens all the way to payment, also while the customer talks
// to someone else, so this leaves room for a sentence every three seconds
export const voiceLimiter = attemptsPerIp(300, FIFTEEN_MINUTES);
