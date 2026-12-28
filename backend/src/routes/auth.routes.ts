import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { customerSignInLimiter, forgotPasswordLimiter, profileUpdateLimiter, resetPasswordLimiter, signUpLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

router.post('/signup', signUpLimiter, AuthController.signUp);
router.post('/signin', customerSignInLimiter, AuthController.signIn);
router.get('/reset-options', AuthController.resetOptions);
router.post('/forgot-password', forgotPasswordLimiter, AuthController.forgotPassword);
router.post('/reset-password', resetPasswordLimiter, AuthController.resetPassword);
router.get('/profile', authMiddleware, AuthController.getProfile);
router.get('/referral', authMiddleware, AuthController.getReferral);
router.put('/profile', profileUpdateLimiter, authMiddleware, AuthController.updateProfile);
router.post('/signout-all', authMiddleware, AuthController.signOutEverywhere);

export default router;
