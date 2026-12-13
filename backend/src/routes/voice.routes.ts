import express, { Router } from 'express';
import { VoiceController } from '../controllers/voice.controller';
import { voiceLimiter } from '../middleware/rateLimit.middleware';
import { MAX_BYTES } from '../services/voice.service';

const router = Router();

// Open to guests, who can fill a cart by voice before signing in
router.post('/prepare', voiceLimiter, VoiceController.prepare);
router.post('/transcribe', voiceLimiter, express.raw({ type: 'application/octet-stream', limit: MAX_BYTES }), VoiceController.transcribe);

export default router;
