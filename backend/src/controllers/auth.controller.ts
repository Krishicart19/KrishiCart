import { Request, Response } from 'express';
import { AuthService, PasswordResetError, ProfileUpdateError } from '../services/auth.service';
import { ReferralService } from '../services/referral.service';

const PASSWORD_MIN_LENGTH = 8;

export const AuthController = {
  async signUp(req: Request, res: Response): Promise<void> {
    try {
      const { fullName, email, mobileNumber, password, pinCode, address, referralCode } = req.body;

      if (!fullName || !email || !mobileNumber || !password || !pinCode || !address) {
        res.status(400).json({ error: 'All fields are required' });
        return;
      }

      if (password.length < PASSWORD_MIN_LENGTH) {
        res.status(400).json({ error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` });
        return;
      }

      const result = await AuthService.signUp({
        fullName,
        email,
        mobileNumber,
        password,
        pinCode,
        address,
      }, typeof referralCode === 'string' && referralCode.trim() ? referralCode : undefined);

      res.status(201).json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sign up failed';
      res.status(400).json({ error: message });
    }
  },

  async signIn(req: Request, res: Response): Promise<void> {
    try {
      const { mobileNumber, password } = req.body;

      if (!mobileNumber || !password) {
        res.status(400).json({ error: 'Mobile number and password are required' });
        return;
      }

      const result = await AuthService.signIn({ mobileNumber, password });
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sign in failed';
      res.status(401).json({ error: message });
    }
  },

  // The signed-in customer's referral code, credit balance and how many friends have joined / earned them a reward
  async getReferral(req: Request, res: Response): Promise<void> {
    try {
      const summary = await ReferralService.summary((req as any).userId);
      if (!summary) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      res.json(summary);
    } catch (error) {
      console.error('Error loading referral summary:', error);
      res.status(500).json({ error: 'Failed to load referral details' });
    }
  },

  async getProfile(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).userId;
      const user = await AuthService.getProfile(userId);

      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      res.json(user);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch profile' });
    }
  },

  async updateProfile(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).userId;
      const { fullName, mobileNumber, pinCode, address, password, currentPassword } = req.body;

      if (password && password.length < PASSWORD_MIN_LENGTH) {
        res.status(400).json({ error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` });
        return;
      }

      const result = await AuthService.updateProfile(userId, {
        fullName,
        mobileNumber,
        pinCode,
        address,
        password,
        currentPassword,
      });

      if (!result) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      // Same shape as before; after a password change it also carries the replacement token
      res.json(result.token ? { ...result.user, token: result.token } : result.user);
    } catch (error) {
      if (error instanceof ProfileUpdateError) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Failed to update profile' });
    }
  },

  // Always the same answer, registered number or not, so this can't be used to find out who has an account
  async forgotPassword(req: Request, res: Response): Promise<void> {
    const mobileNumber = typeof req.body.mobileNumber === 'string' ? req.body.mobileNumber.trim() : '';
    if (!/^\d{10}$/.test(mobileNumber)) {
      res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
      return;
    }
    try {
      await AuthService.requestPasswordReset(mobileNumber);
    } catch (error) {
      // An SMS failure is logged for us but not revealed, for the same reason
      console.error('Password reset SMS failed:', error instanceof Error ? error.message : error);
    }
    res.json({ message: 'If this number has a KrishiCart account, a 6-digit code has been sent to it by SMS.' });
  },

  async resetPassword(req: Request, res: Response): Promise<void> {
    const { mobileNumber, code, newPassword } = req.body;
    if (typeof mobileNumber !== 'string' || typeof code !== 'string' || typeof newPassword !== 'string' || !/^\d{6}$/.test(code.trim())) {
      res.status(400).json({ error: 'Enter your mobile number, the 6-digit code and a new password' });
      return;
    }
    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      res.status(400).json({ error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` });
      return;
    }
    try {
      await AuthService.resetPassword(mobileNumber.trim(), code.trim(), newPassword);
      res.json({ message: 'Password changed. Sign in with your new password.' });
    } catch (error) {
      if (error instanceof PasswordResetError) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Failed to reset password' });
    }
  },

  async signOutEverywhere(req: Request, res: Response): Promise<void> {
    try {
      await AuthService.signOutEverywhere((req as any).userId);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: 'Failed to sign out' });
    }
  },
};
