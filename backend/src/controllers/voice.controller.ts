import { Request, Response } from 'express';
import { VoiceBusyError, VoiceInputError, VoiceService } from '../services/voice.service';

export const VoiceController = {
  // The app calls this when voice shopping opens, so the model is ready by the time the customer has spoken
  prepare(req: Request, res: Response): void {
    VoiceService.prepare();
    res.status(202).json({ message: 'Getting ready' });
  },

  async transcribe(req: Request, res: Response): Promise<void> {
    try {
      const audio = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      res.json({ text: await VoiceService.transcribe(audio) });
    } catch (error) {
      if (error instanceof VoiceInputError) res.status(400).json({ error: error.message });
      else if (error instanceof VoiceBusyError) res.status(503).json({ error: error.message });
      else {
        console.error('Error transcribing voice:', error);
        res.status(500).json({ error: 'Failed to understand the recording' });
      }
    }
  },
};
